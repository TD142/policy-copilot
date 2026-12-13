import { buildApp } from "./app.ts";
import { connectDatabase } from "./db/client.ts";
import { createServices } from "./services/index.ts";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
const port = Number(process.env.PORT ?? 3001);

const { db } = await connectDatabase(databaseUrl);
const app = await buildApp({ services: createServices(db), logger: true });
await app.listen({ port, host: "127.0.0.1" });
