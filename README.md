# Policy Copilot

Import a Word security policy, edit it in the browser, and map it to ISO/IEC 27001:2022
Annex A controls with grounded, cited AI suggestions. Also available to Claude (or any MCP
client) as an MCP server.

_Full README coming with milestone 8._

## MCP server

The MCP server exposes the same services as the HTTP API, over stdio:

| Tool | Input | Returns |
|---|---|---|
| `policy_list` | — | Stored policies (id, title, dates) |
| `policy_sections` | `documentId` | Headings with block ids and how many blocks sit under each |
| `policy_search` | `documentId`, `query` | Blocks containing the text (case-insensitive) |
| `controls_list` | `theme?` | Annex A controls (id, theme, title) |
| `controls_map` | `documentId` | The grounded analysis: mappings with citations, gaps, drop count |

Run it with `pnpm -s mcp` (the `-s` keeps pnpm's own output off stdout, which carries the
protocol). It needs the database running (`pnpm db:up`) and `.env` set up; `controls_map`
also needs AWS credentials for Bedrock.

### Claude Desktop

Add this to `~/Library/Application Support/Claude/claude_desktop_config.json`, with absolute
paths for your machine (`which node` gives the first one), then restart Claude Desktop:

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

Node 22.18 or later is required (it runs the TypeScript directly).

### Claude Code

```sh
claude mcp add policy-copilot -- node --env-file="$PWD/.env" \
  --disable-warning=ExperimentalWarning "$PWD/apps/api/src/mcp.ts"
```
