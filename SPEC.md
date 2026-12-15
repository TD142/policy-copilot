# Policy Copilot — build spec

Handover document. Read with `CLAUDE.md` (rules) and `PLAN.md` (why this exists).

## 1. Product in one paragraph

A user uploads a security policy (.docx). It opens in a TipTap editor. A side panel shows
which ISO/IEC 27001:2022 Annex A controls the policy covers, where it is weak, and what is
missing. Every suggestion cites the exact paragraphs it is based on; clicking a citation
scrolls to and highlights that paragraph. The same capabilities are exposed as an MCP server,
so Claude Desktop (or any MCP client) can query and analyse policies. An eval suite in CI
measures citation validity and mapping accuracy on hand-labelled sample policies.

## 2. Non-negotiables

- **Grounding:** the model never invents ids. It returns only block ids that exist in the
  document and control ids that exist in the framework. The server validates every id and
  drops any suggestion with an unknown one. No "closest match" fallback.
- **Public/self-made data only:** sample policies are written for this repo; framework data is
  control ids + titles only (see §5). No employer material of any kind.
- **Small scope:** see §10. Ship the core loop end to end before polishing anything.

## 3. Architecture

```
apps/web  (Vite + React + TS)
  ├─ upload .docx ──► POST /documents           (apps/api)
  ├─ TipTap editor  ◄─ GET /documents/:id        (TipTap JSON with block ids)
  └─ Mappings panel ◄─ POST /documents/:id/analyse

apps/api  (Fastify + TS)
  ├─ packages/importer   .docx → TipTap JSON (+ block ids)
  ├─ packages/core       domain types, framework data, grounding/validation
  ├─ packages/llm        Claude on Bedrock, structured outputs
  ├─ routes → services → repositories (Drizzle) → Postgres (documents, analyses)
  └─ MCP server (second entry point, stdio) → the same services

packages/evals  (Vitest)
  └─ golden cases → run analysis → score → markdown report → CI threshold
```

## 4. Repo layout

```
policy-copilot/
  apps/
    web/            Vite React app
    api/            Fastify server + MCP server (src/mcp)
  packages/
    core/           types, framework JSON, grounding.ts
    importer/       docx → tiptap
    llm/            prompts, structured-output calls
    evals/          cases/, run.ts, report
  samples/          3–4 sample policies (.docx) written for this repo
  .github/workflows/ci.yml
  CLAUDE.md  SPEC.md  PLAN.md  README.md
```
pnpm workspace, TypeScript project references, ESLint + Prettier, Vitest everywhere.

## 5. Data

### Framework
`packages/core/src/framework/iso27001-2022-annex-a.json` — 93 controls:
```json
[{ "id": "A.5.1", "theme": "Organizational", "title": "Policies for information security" }]
```
**Only ids, themes and titles** (short factual labels). Do not copy ISO control text or
guidance — it is copyrighted. If a one-line description is useful, write it ourselves.

### Document model (TipTap JSON, plus ids)
Every block node (paragraph, heading, listItem, tableCell paragraph) gets `attrs.blockId`,
stable and human-readable: `b-001`, `b-002`… Assigned by the importer in document order.
TipTap extension `BlockId` preserves the attribute and assigns ids to new blocks on edit.

```ts
type Block = { id: string; type: "heading" | "paragraph" | "listItem"; level?: number; text: string };
type PolicyDocument = { id: string; title: string; content: TipTapJSON; blocks: Block[]; createdAt: string };
```
`blocks` is a flattened, plain-text index derived from `content` (used for prompts, search,
validation).

### Analysis
```ts
type Mapping = {
  controlId: string;            // must exist in framework
  coverage: "covered" | "partial";
  rationale: string;            // ≤ 2 sentences
  citations: string[];          // block ids, ≥ 1, all must exist in the document
};
type Gap = { controlId: string; reason: string };   // relevant control not addressed
type Analysis = { documentId: string; mappings: Mapping[]; gaps: Gap[]; dropped: number; model: string; createdAt: string };
```
`dropped` = number of model suggestions removed by validation (shown in UI and evals).

## 6. Importer (`packages/importer`)

From scratch: `jszip` to open the .docx, `fast-xml-parser` (or similar) for `word/document.xml`
and `word/styles.xml`. **Do not use mammoth/docx libraries for the conversion itself** — writing
it is part of the point.

v1 supports:
- paragraphs and headings (Heading 1–3 via style id, following `basedOn` chains);
- bold / italic / underline runs;
- bullet and numbered lists (via `numPr` + `numbering.xml`, nesting by `ilvl`);
- simple tables (rows/cells with paragraphs; no merged cells);
- pagination rules kept as attrs: `keepNext`, `keepLines`, `widowControl` on paragraphs
  (resolved through styles), and hard page breaks (`<w:br w:type="page"/>`, `pageBreakBefore`)
  as a `pageBreak` node — so the editor can break pages where Word does (§10a);
- ignores images, headers/footers, fields, comments, tracked changes (warn, don't fail).

Output: TipTap JSON + `blocks` index + `warnings[]`.
Tests: one fixture per feature (small .docx files in `packages/importer/fixtures`), snapshot
the JSON, plus a test that ids are sequential and unique.

## 7. LLM layer (`packages/llm`)

- Claude on **Amazon Bedrock** via `@anthropic-ai/bedrock-sdk` (personal AWS account; credentials
  from the AWS profile, no API key in the repo). Model id from env (`ANALYSIS_MODEL`, default
  the EU inference profile `eu.anthropic.claude-sonnet-4-6`; Sonnet 5.5 once the AWS account
  has access to it).
- Structured output via **structured outputs** (`output_config.format` from the Zod schema,
  `messages.parse`). Forced `tool_choice` is rejected by current models, so it is not used.
  Refusal / truncation / unparseable output → `ANALYSIS_FAILED` (server-side refusal fallbacks
  are not available on Bedrock).
- Prompt inputs: the `blocks` index (id + text, chunked by section if long) and the list of
  framework control ids + titles. Instructions: cite only given block ids; use only given
  control ids; prefer fewer, well-cited mappings; British English.
- Then `core/grounding.ts` validates: unknown control id → drop; any unknown citation → drop
  the mapping; empty citations → drop. Count drops.
- Cache by document content hash + model + prompt version to avoid repeat cost (stored in
  `analyses`); the static instructions + control list are also prompt-cached.

## 8. API (`apps/api`)

| Method | Path | Body / result |
|---|---|---|
| POST | `/documents` | multipart .docx → `PolicyDocument` |
| GET | `/documents` | list (id, title, createdAt) |
| GET | `/documents/:id` | `PolicyDocument` |
| PUT | `/documents/:id` | `{ content }` → re-derive blocks |
| POST | `/documents/:id/analyse` | → `Analysis` |
| GET | `/framework` | controls list |

Validation with Zod (fastify-type-provider-zod). Errors as `{ error: { code, message } }`.
**Tom hand-writes `POST /documents/:id/analyse` and its tests** (see CLAUDE.md).

## 9. MCP server (`apps/api/src/mcp`)

Official `@modelcontextprotocol/sdk`, stdio transport, runnable via `pnpm -s mcp`. Lives in
`apps/api` as a second entry point so it reuses the same services as the HTTP routes.
Tools (underscores, not dots: Claude's API rejects dots in tool names):
- `policy_list` — documents (id, title).
- `policy_sections` — `{ documentId }` → headings with block ids and child block counts.
- `policy_search` — `{ documentId, query }` → matching blocks (id + text), case-insensitive.
- `controls_list` — `{ theme? }` → framework controls.
- `controls_map` — `{ documentId }` → runs the grounded analysis, returns `Analysis`.
- `policy_suggest` — `{ documentId, controlId }` → proposed wording (insert or replace, anchored
  to a block id), checked against the document.
- `policy_coverage` — Annex A coverage across all policies, from stored analyses (as `GET /coverage`).
The five lookups are read-only; the two that call the model are annotated as not read-only.
Each tool has a precise description; inputs validated with Zod; structured output schemas.
README section: how to add it to Claude Desktop config, with a screenshot.

## 10. Web (`apps/web`)

- Shell: top bar (app mark, breadcrumb, framework) over a sidebar; the sidebar shrinks to icons
  on a policy so the A4 page and the panel fit.
- Policies (home): a table (search; filters All / Needs analysis / Has gaps; per-policy
  coverage bar, covered / partial / gap counts, last analysed) with rename and delete in a row
  menu (dialogs; analyses are deleted with the policy). Under it, coverage by Annex A theme and
  a policies × themes grid; beside it, overall coverage, what needs attention (out-of-date
  policies with Analyse, top gaps) and recent activity (`GET /activity`: imports, edits and
  analyses, newest first). Import from a button or by dropping a .docx anywhere on the page.
- Document view (editor left, panel right); coverage.
- Coverage (`GET /coverage`): every Annex A control with its best status across all policies'
  latest stored analyses (covered > partial > gap > not addressed), grouped by theme, filterable
  by status, with links to the policies behind each. Policies never analysed or changed since
  are listed with an Analyse button. No model call to build it.
- Editor: TipTap StarterKit + Table + `BlockId` extension; save on button (no autosave in v1).
- Panel: "Analyse" button → mappings grouped by theme, each with coverage badge, rationale,
  citation chips; gaps list; "n suggestions dropped by validation" note.
- Clicking a citation: scroll the block into view and add a temporary highlight decoration.
- Suggestions: "Suggest wording" on a gap, "Strengthen" on a partial mapping →
  `POST /documents/:id/suggestions` → shown in the document as decorations (rewrite struck
  through, proposed text beneath its anchor) with Accept / Reject in the document and the panel.
  Accept is an ordinary undoable edit; rewrites keep the block id.
- TanStack Query for server state; accessible (buttons, labels, focus).
- Components: Radix Themes, re-exported from `components/ui` so pages import from one place;
  `theme.css` replaces the accent scale with the brand green and sets panels, radius and the
  Instrument Sans font. Radix CSS sits in a cascade layer between Tailwind's reset and its
  utilities, so Tailwind is used for layout around the components. Tailwind's colour utilities
  read Radix variables (`@theme inline`), so there is one palette for both, in light and dark.
- Dark mode follows the system until the top-bar toggle is used; the choice is kept per browser.
- Original, restrained visual design — not a default template look.

## 10a. Pagination and export (fidelity)

Goal: what the editor shows is what Word shows, and what is exported is what the editor shows.

- **Pages:** `tiptap-pagination-plus` flows content onto fixed A4 pages (fixed pitch = page
  height + gap). A `pageBreak` node grows to reach the next page's body.
- **Word rules:** a `WordPagination` extension applies `keepLines`, `keepNext` (chains move
  together) and `widowControl`. It measures line tops in the DOM and inserts spacer decorations
  (before a paragraph, or before the line that starts the next page), running passes in
  document order until nothing moves (capped). The decision is a pure function
  `breakLine(lines, fits, rules) → lineIndex | null`, unit-tested on its own. The editor DOM
  carries `data-pagination="pending" | "settled"`.
- **Export (done, without pagination):** `GET /documents/:id/export.docx` writes the saved
  content as OpenXML (`packages/exporter`, no docx library), A4 with explicit paragraph rules,
  and Word paginates it. Tested by round trip: import(export(doc)) equals doc for every sample.
- **Export with editor pagination (planned):** wait for `settled`, slice the editor into pages at the pagination breaks, clean
  ProseMirror artefacts, send the per-page content to the API.
  - `.docx`: the API builds OpenXML from the per-page content with an explicit page break at
    each page start, so Word paginates exactly as the editor did. Trade-off: those breaks are
    hard breaks if the file is later edited in Word.
  - PDF: the API renders the same pages with headless Chromium (Playwright).
- Out of scope: splitting table rows across pages (rows move whole), Google Docs layout rules,
  cover pages/branding, a Word-reference fidelity harness.
- Tests: `breakLine` unit tests; an export→import test that the reimported document has the
  same blocks and a page break at each editor page start.

## 11. Evals (`packages/evals`)

- `samples/`: 3–4 policies written for this repo (e.g. Access Control, Acceptable Use,
  Incident Management, Supplier Security), 1–3 pages each.
- `cases/*.json`: per sample, hand-labelled expected mappings
  `{ controlId, mustCiteAnyOf: [blockId…] }` and `mustNotMap: [controlId…]`. 20–30 total.
- Metrics per run:
  - **citation validity** (after grounding, should be 100%; also report pre-grounding rate);
  - **precision / recall** of control ids vs labels;
  - **citation hit rate**: for each expected mapping, did it cite one of `mustCiteAnyOf`;
  - optional **LLM-judge** score (1–5) on rationale quality, with the judge prompt in repo.
- Labels also list `acceptable` controls (fine to map, not required); anything else mapped
  counts against precision. Each sample runs 3 times (`EVAL_RUNS`); figures are means.
- **Closing gaps**: for up to three gaps or partial mappings per sample (from the first run),
  request a suggestion, apply it to the blocks as the editor's Accept would, re-analyse, and
  count it closed if the control is now covered and cites the new text. Also reports controls
  the re-analysis stopped mapping.
- Output `packages/evals/report.md` (table per sample + totals + closing gaps). CI fails if
  recall, precision, citation hit rate or gaps closed is below 0.7.
- CI runs evals only on `main` and when `EVALS_AWS_*` secrets (Bedrock-only IAM user) exist;
  unit tests always.

## 12. Milestones (each ends with something runnable + committed)

1. **Scaffold** — workspace, lint/test/CI, `core` types, framework JSON, sample policies.
   ✓ `pnpm test` green in CI.
2. **Importer** — fixtures + tests for every v1 feature. ✓ samples import with no errors.
3. **API + web shell** — upload → view in TipTap with block ids. ✓ round-trip save works.
4. **Grounded analysis** — llm package + grounding + `/analyse` (Tom writes the route).
   ✓ unit tests for grounding drop rules; manual run on a sample.
5. **Panel UX** — mappings, gaps, citation scroll/highlight. ✓ demoable end to end.
6. **MCP server** — five tools; tested from Claude Desktop. ✓ screenshot in README.
7. **Evals** — cases, scoring, report, CI threshold. ✓ report committed.
8. **README + demo** — architecture diagram, design decisions/trade-offs, eval results,
   GIF, live deploy (Vercel for web; Fly/Render/Railway for API) optional.
9. **Pagination** — pagination-plus, `pageBreak`, `WordPagination` (§10a). ✓ sample policies
   break pages where Word does (checked by eye against Word's PDF).
10. **Export** — page slicing, `.docx` and PDF routes (§10a). ✓ export→import test green;
   exported .docx and PDF page breaks match the editor.

## 13. Out of scope (v1)

Auth, multi-user, PDF import, payments, streaming,
fine-tuning, vector DB/RAG (documents are small enough to send whole by section).

## 14. Interview talking points this should produce

- Why grounding by id + server-side validation beats "please don't hallucinate" prompts.
- Structured output via tool use; how drops are measured.
- Eval design: labelled cases, precision/recall, CI gate, what the judge does and doesn't catch.
- MCP: tool design (narrow, read-only, precise descriptions).
- Importer: OpenXML basics, style inheritance, numbering.
