import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { buildApp } from "./app.ts";
import { openStore } from "./store.ts";

const databasePath = process.env.DATABASE_PATH ?? "data/policy-copilot.db";
const port = Number(process.env.PORT ?? 3001);

mkdirSync(dirname(databasePath), { recursive: true });
const app = await buildApp({ store: openStore(databasePath), logger: true });
await app.listen({ port, host: "127.0.0.1" });
