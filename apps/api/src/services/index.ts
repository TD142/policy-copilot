import { createAnalyser } from "@policy-copilot/llm";
import type { Database } from "../db/client.ts";
import { createAnalysisRepository } from "../repositories/analyses.ts";
import { createDocumentRepository } from "../repositories/documents.ts";
import { createActivityService } from "./activity.ts";
import { createAnalysisService } from "./analyses.ts";
import { createDocumentService } from "./documents.ts";

export type Services = {
  documents: ReturnType<typeof createDocumentService>;
  analyses: ReturnType<typeof createAnalysisService>;
  activity: ReturnType<typeof createActivityService>;
};

/** Wires repositories and the analyser into the services. Shared by the HTTP and MCP servers. */
export const createServices = (db: Database): Services => {
  const documents = createDocumentRepository(db);
  const analyses = createAnalysisRepository(db);
  // Bedrock credentials come from AWS_PROFILE/AWS_REGION; an empty ANALYSIS_MODEL means the default.
  const analyser = createAnalyser({ model: process.env.ANALYSIS_MODEL || undefined });
  return {
    documents: createDocumentService(documents),
    analyses: createAnalysisService({ documents, analyses, analyser }),
    activity: createActivityService({ documents, analyses }),
  };
};
