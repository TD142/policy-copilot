# Policy Copilot — plan

A portfolio project: upload a security policy (.docx), edit it in a TipTap editor, and get
AI suggestions that map it to a public framework (ISO 27001 Annex A), with every suggestion
cited to a real paragraph and checked by evals.

Built from scratch with public data only. No code, data, prompts or designs from any employer.

## Why it exists (the interview story)
- **Node/TypeScript backend** — fills the "Node" gap.
- **An MCP server built end to end** — not just tools on someone else's server.
- **Evals in CI** — "how do you know the AI is right?" has a real answer.
- **Document import + TipTap** — shows the editor expertise in a fresh codebase.

## Stack
- pnpm workspace, TypeScript everywhere.
- `apps/web` — Vite + React + TipTap + TanStack Query + Tailwind.
- `apps/api` — Node + Fastify (REST for the web app).
- `packages/importer` — .docx -> TipTap JSON, written from scratch (jszip + an XML parser).
- `packages/mcp` — MCP server (official TypeScript SDK) exposing the policy tools.
- `packages/evals` — golden cases + checks, run with Vitest in GitHub Actions.
- Claude via the Anthropic API (own key).

## Scope (about a week of evenings, keep it small)
1. **Importer:** headings, paragraphs, bold/italic, bullet and numbered lists, simple tables.
   Each block gets a stable id (`b-001`). Keeps Word's page-break rules.
2. **Editor:** show the imported document in TipTap on A4 pages that break where Word does; save as JSON.
3. **Framework data:** ISO 27001:2022 Annex A control ids + titles (public list) as JSON.
4. **MCP tools:**
   - `policy.list` — list documents.
   - `policy.sections` — list sections with block ids.
   - `policy.search` — find paragraphs mentioning a term.
   - `controls.list` — framework controls.
   - `controls.map` — suggest which controls a section covers, each with cited block ids.
5. **Grounding:** the model only returns block ids and control ids; the server drops any id
   that isn't in the document or the framework (same idea as "no invented links").
6. **UI:** a side panel listing suggested control mappings; clicking one scrolls to and
   highlights the cited paragraph.
7. **Evals:** 20-30 cases from 3-4 sample policies I write myself:
   - citation validity (every cited block exists) — must be 100%;
   - mapping precision/recall against hand-labelled expectations;
   - a small LLM-judge check on suggestion quality;
   - run in CI with a pass threshold, results written to a markdown report.
8. **Export:** .docx and PDF sliced from the editor's pages, so the output matches the screen.
9. **README:** architecture diagram, design decisions and trade-offs, eval results, demo GIF.

## Order
- [ ] Day 1: workspace scaffold, sample policies, framework JSON.
- [ ] Day 2: importer + tests.
- [ ] Day 3: web app with TipTap showing imported docs.
- [ ] Day 4: grounded mapping + side panel.
- [ ] Day 5: MCP server + tools; try it from Claude Desktop.
- [ ] Day 6: evals + CI.
- [ ] Day 7: README, GIF, polish.
- [ ] Then: pagination, then export (SPEC §10a, milestones 9–10).

## Out of scope
Auth, multi-tenancy, PDF import, payments.
