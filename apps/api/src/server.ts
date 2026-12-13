import { createAnalyser } from "@policy-copilot/llm";
import { buildApp } from "./app.ts";
import { connectDatabase } from "./db/client.ts";
import { createAnalysisRepository } from "./repositories/analyses.ts";
import { createDocumentRepository } from "./repositories/documents.ts";
import { createAnalysisService } from "./services/analyses.ts";
import { createDocumentService } from "./services/documents.ts";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
const port = Number(process.env.PORT ?? 3001);

const { db } = await connectDatabase(databaseUrl);
const documents = createDocumentRepository(db);
const analyses = createAnalysisRepository(db);
// Bedrock credentials come from AWS_PROFILE/AWS_REGION; an empty ANALYSIS_MODEL means the default.
const analyser = createAnalyser({ model: process.env.ANALYSIS_MODEL || undefined });

const app = await buildApp({
  services: {
    documents: createDocumentService(documents),
    analyses: createAnalysisService({ documents, analyses, analyser }),
  },
  logger: true,
});
await app.listen({ port, host: "127.0.0.1" });
