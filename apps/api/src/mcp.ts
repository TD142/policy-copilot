import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { connectDatabase } from "./db/client.ts";
import { createMcpServer } from "./mcp/server.ts";
import { createServices } from "./services/index.ts";

// stdout carries the MCP protocol, so nothing else may write to it.
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");

const { db } = await connectDatabase(databaseUrl);
await createMcpServer(createServices(db)).connect(new StdioServerTransport());
