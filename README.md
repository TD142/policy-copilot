# Policy Copilot

Import a Word security policy, edit it in the browser, and map it to ISO/IEC 27001:2022
Annex A controls. Every suggestion cites the paragraphs it relies on, every id is checked
against the document and the framework before anyone sees it, and an eval suite measures how
good the suggestions are. The same tools are available to Claude, or any MCP client, through
an MCP server.

Built independently from public information; no employer code, data or materials.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dashboard-dark.jpg" />
  <img alt="The Policies dashboard: each policy's Annex A coverage, coverage by theme, what needs attention and recent activity" src="docs/dashboard-light.jpg" />
</picture>

## What it does

- **Imports .docx** with a from-scratch OpenXML converter: headings (through style
  inheritance), bold/italic/underline, bullet and numbered lists from `numbering.xml`, tables,
  and Word's pagination rules. Anything it can't represent is reported as a warning, not a
  failure.
- **Edits in TipTap** on an A4 page. Every paragraph and heading carries a stable block id
  (`b-012`) that survives editing, so citations stay valid.
- **Maps to Annex A** with Claude: which controls the policy covers or partly covers, why, and
  which paragraphs show it, plus relevant controls it misses. Clicking a citation scrolls to
  and highlights the paragraph.
- **Suggests wording** to close a gap or strengthen a partial mapping: a new paragraph or a
  rewrite of an existing one, in the policy's own voice and roles. Suggestions appear in the
  document like tracked changes, with Accept and Reject; nothing changes until you accept.
- **Exports to Word**: the saved policy as a .docx (A4, real Word headings, lists and tables),
  written from scratch as OpenXML. A test imports every exported sample and checks it comes
  back identical.
- **Shows coverage across all policies**: every Annex A control with its best status over all
  your policies (covered, partial, gap, not addressed), filterable, with links to the policies
  behind each, built from stored analyses without another model call.
- **Opens on a dashboard**: each policy's coverage and gaps, coverage by Annex A theme, a
  policies-by-theme grid, what needs attention and recent activity. Light and dark mode.
- **Exposes it over MCP**: seven tools for listing, outlining and searching policies, listing
  controls, running the mapping, drafting suggestions and reading coverage.


| Editing, with a cited paragraph highlighted | Coverage across every policy |
| --- | --- |
| ![The editor: a policy on an A4 page beside its Annex A mapping, with a cited paragraph highlighted](docs/editor.jpg) | ![Coverage: Annex A controls by theme with status and the policies behind each](docs/coverage.jpg) |

## Architecture

```mermaid
flowchart LR
  subgraph web["apps/web · React + TipTap"]
    editor[Editor] --- panel[Mapping panel]
  end
  subgraph api["apps/api · Fastify"]
    routes[HTTP routes] --> services
    mcp[MCP server · stdio] --> services
    services[Services] --> repos[Repositories · Drizzle]
  end
  web -- REST --> routes
  claude[Claude Desktop / Code] -- MCP --> mcp
  repos --> pg[(Postgres)]
  services --> importer[packages/importer<br/>.docx → TipTap JSON]
  services --> exporter[packages/exporter<br/>TipTap JSON → .docx]
  services --> llm[packages/llm<br/>Claude on Bedrock]
  services --> core[packages/core<br/>schemas · framework · grounding]
  evals[packages/evals] --> llm
  evals --> core
```

| Package | Role |
|---|---|
| `packages/core` | Zod schemas shared by every layer, the Annex A list (ids, themes, titles only), block indexing, `ground()` |
| `packages/importer` | .docx → TipTap JSON + block index + warnings |
| `packages/exporter` | TipTap JSON → .docx, written as OpenXML by hand; importing an export gives back the same document |
| `packages/llm` | Prompt, structured-output call to Claude on Amazon Bedrock, cache key |
| `packages/evals` | Labelled cases, scoring, report, CI threshold |
| `apps/api` | Fastify REST API and MCP server over the same services; Postgres via Drizzle |
| `apps/web` | Vite + React + TipTap + TanStack Query + Tailwind |

## How an analysis is kept honest

1. **The model only sees ids it may use.** The prompt lists the 93 Annex A controls and the
   policy as numbered blocks (`[b-012] (paragraph) Access is reviewed quarterly…`).
2. **Structured outputs** constrain the reply to the analysis schema, so it always parses.
3. **Grounding** (`packages/core/src/grounding.ts`) then checks the ids. A mapping is dropped if
   its control isn't in Annex A, if it cites nothing, or if *any* citation isn't a block in the
   document; one invented citation means the others can't be trusted either. Gaps with unknown
   controls are dropped, and each control appears once (a repeat mapping, or a gap for a control
   that's already mapped, is dropped). The number dropped is stored and shown.
   Suggestions get the same treatment: the block they anchor to must exist, and headings are
   never rewritten.
4. **Evals** measure what grounding can't: whether the right controls were mapped, citing the
   right paragraphs.

Prompt instructions alone ("don't make up ids") reduce invention; checking the ids afterwards
makes it impossible for an invented one to reach the user, and counting drops shows how often
the model tried.

## Evals

Four sample policies written for this repo, labelled by hand: 26 expected mappings, each with
the paragraphs that should be cited, plus controls that are acceptable to map and controls that
must not be. Each sample runs three times and the figures are means.

Latest run (Claude Sonnet 4.6 on Bedrock), from [`packages/evals/report.md`](packages/evals/report.md):

| Metric | Result | CI threshold |
|---|---:|---:|
| Recall (expected controls mapped) | 96% | ≥ 70% |
| Precision (mapped controls that were expected or acceptable) | 100% | ≥ 70% |
| Citation hit rate (expected controls citing a labelled paragraph) | 96% | ≥ 70% |
| Valid citations before grounding | 100% | — |
| Gaps closed by an accepted suggestion (12 tried) | 100% | ≥ 70% |

**Closing gaps** is a closed loop over the suggestion feature: for up to three gaps or partial
mappings per sample, the eval asks for wording, applies it exactly as the editor's Accept would,
analyses the changed policy again, and counts it closed only if the control is now covered *and*
cites the new text. It also lists controls the re-analysis stopped mapping. In the latest run
those were all controls labelled merely acceptable (A.5.11, A.6.1), within normal run-to-run
variation, so no suggestion knocked out an expected mapping. The caveat: the same model writes
the wording and then judges it, so this proves the loop is consistent, not that an auditor would
agree.

Each label also records the start of the paragraph it cites, and a unit test checks it against
the sample, so a change in how the importer numbers blocks can't silently point the labels at
other text.

The one consistent miss: the incident policy's "report to the ICO within 72 hours" is labelled
as A.5.5 *Contact with authorities*; the model lists A.5.5 as a gap every time, reading the
control as maintaining contacts rather than notifying. That's a defensible reading, and the
label is kept rather than changed to suit the model.

**Limits.** The labels are mine, not an auditor's, and the samples are short and clearly
written, so these numbers say the pipeline works rather than that it's ready for real audits.
Harder cases (long policies, vague wording, distractor sections) are the obvious next step.

Run them with `pnpm -s evals`. CI runs them on `main` when Bedrock credentials are set as
secrets.

## Design decisions and trade-offs

- **Ids, not quotes.** Citing block ids makes citations checkable with a set lookup; quoting
  text would need fuzzy matching and still couldn't prove the quote is from this document.
- **Whole document in one call.** Policies are a few pages, so the full text fits easily; no
  RAG or vector store. Long documents would need chunking by section.
- **Cached analyses.** Results are stored by a hash of the block text, model and prompt
  version. Formatting changes don't change the blocks, so they don't trigger (or pay for) a new
  analysis. The control list is prompt-cached across documents.
- **Bedrock, not the Anthropic API.** Runs on my own AWS account with IAM credentials, so
  there's no API key in the project. Server-side refusal fallbacks aren't available there; a
  refusal returns `502 ANALYSIS_FAILED`.
- **Structured outputs, not a forced tool call.** Current Claude models reject a forced
  `tool_choice`; structured outputs give the same typed result.
- **One set of services, two front doors.** HTTP routes and MCP tools are thin adapters over
  the same services, so behaviour and errors match. Domain errors map to HTTP status codes in
  one place.
- **MCP tool names use underscores.** Claude's API doesn't accept dots in tool names. The two
  tools that call the model are not marked read-only, so clients ask before running them.
- **Suggestions as decorations, not document content.** Pending suggestions are drawn over the
  document and only become an ordinary, undoable edit on Accept, so a half-reviewed suggestion
  can never be saved by accident. Rewrites keep the paragraph's block id, so citations of it
  stay valid; block ids are never reused after a delete.
- **Defensive input handling.** Uploads are capped at 10 MB and each part of the .docx at 20 MB
  once decompressed (a small zip can expand to gigabytes); saves carry the version they were
  based on, so a save from a stale tab gets 409 instead of overwriting newer work.
- **Importer written from scratch** (`jszip` + `fast-xml-parser`) rather than using a
  conversion library, to keep block ids and Word's pagination properties under control.

## Running it

Needs Node 22.18+, pnpm and Docker.

```sh
pnpm install
cp .env.example .env    # set AWS_PROFILE / AWS_REGION for Bedrock
pnpm db:up              # Postgres on localhost:5434
pnpm seed               # optional: import the sample policies (add --analyse to map them too)
pnpm dev                # web on http://localhost:5173, API on http://127.0.0.1:3001 (docs at /docs)
```

| Command | |
|---|---|
| `pnpm test` | Unit and API tests (no model calls) |
| `pnpm lint` / `pnpm typecheck` | ESLint + Prettier / TypeScript |
| `pnpm -s evals` | Eval suite against the real model |
| `pnpm analyse:sample [file.docx]` | One analysis, printed with token use |
| `pnpm -s mcp` | MCP server on stdio |

The analysis needs AWS credentials with access to Claude on Bedrock (`bedrock:InvokeModel` on
the EU Sonnet inference profile). Everything else runs without them.

## MCP server

| Tool | Input | Returns |
|---|---|---|
| `policy_list` | — | Stored policies (id, title, dates) |
| `policy_sections` | `documentId` | Headings with block ids and how many blocks sit under each |
| `policy_search` | `documentId`, `query` | Blocks containing the text (case-insensitive) |
| `controls_list` | `theme?` | Annex A controls (id, theme, title) |
| `policy_coverage` | — | Every Annex A control's best status across all policies, from stored analyses |
| `controls_map` | `documentId` | The grounded analysis: mappings with citations, gaps, drop count (calls the model) |
| `policy_suggest` | `documentId`, `controlId` | Proposed wording for that control, anchored to a block (calls the model) |

It needs the database running and `.env` set up. Use `pnpm -s mcp` (the `-s` keeps pnpm's own
output off stdout, which carries the protocol), or point a client at Node directly.

**Claude Desktop:** add to `~/Library/Application Support/Claude/claude_desktop_config.json`
with absolute paths (`which node` gives the first), then restart it:

```json
{
  "mcpServers": {
    "policy-copilot": {
      "command": "/absolute/path/to/node",
      "args": [
        "--env-file=/absolute/path/to/policy-copilot/.env",
        "--disable-warning=ExperimentalWarning",
        "/absolute/path/to/policy-copilot/apps/api/src/mcp.ts"
      ]
    }
  }
}
```

**Claude Code:**

```sh
claude mcp add policy-copilot -- node --env-file="$PWD/.env" \
  --disable-warning=ExperimentalWarning "$PWD/apps/api/src/mcp.ts"
```

## Not in v1

Auth and multiple users, PDF import, export back to .docx/PDF, and pagination that matches
Word page for page. The importer already keeps Word's page-break properties for the last two.

## Data

The sample policies are fictional and written for this repo. The framework data is the public
list of ISO/IEC 27001:2022 Annex A control ids, themes and titles; no control text from the
standard is included.
