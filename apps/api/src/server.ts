import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { buildApp } from "./app.ts";
import { createDocumentRepository } from "./repositories/documents.ts";
import { createDocumentService } from "./services/documents.ts";

const databasePath = process.env.DATABASE_PATH ?? "data/policy-copilot.db";
const port = Number(process.env.PORT ?? 3001);

mkdirSync(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);

const app = await buildApp({
  services: { documents: createDocumentService(createDocumentRepository(db)) },
  logger: true,
});
await app.listen({ port, host: "127.0.0.1" });
