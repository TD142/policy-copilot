import { AnalysisSchema, ApiErrorSchema, LatestAnalysisSchema } from "@policy-copilot/core";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AnalysisService } from "../services/analyses.ts";

const DocumentParams = z.object({ id: z.string() });

export const analysisRoutes =
  (analyses: AnalysisService): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/documents/:id/analysis",
      {
        schema: {
          summary: "The latest stored analysis, and whether it matches the current text",
          params: DocumentParams,
          response: { 200: LatestAnalysisSchema, 404: ApiErrorSchema },
        },
      },
      (request) => analyses.latest(request.params.id),
    );

    app.post(
      "/documents/:id/analyse",
      {
        schema: {
          summary: "Map a document to Annex A controls (reuses a stored result if unchanged)",
          params: DocumentParams,
          response: { 200: AnalysisSchema, 404: ApiErrorSchema, 502: ApiErrorSchema },
        },
      },
      (request) => analyses.analyse(request.params.id),
    );
  };
