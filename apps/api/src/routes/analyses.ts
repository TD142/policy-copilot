import { AnalysisSchema, ApiErrorSchema } from "@policy-copilot/core";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AnalysisService } from "../services/analyses.ts";

export const analysisRoutes =
  (analyses: AnalysisService): FastifyPluginAsyncZod =>
  async (app) => {
    app.post(
      "/documents/:id/analyse",
      {
        schema: {
          summary: "Map a document to Annex A controls (reuses a stored result if unchanged)",
          params: z.object({ id: z.string() }),
          response: { 200: AnalysisSchema, 404: ApiErrorSchema, 502: ApiErrorSchema },
        },
      },
      (request) => analyses.analyse(request.params.id),
    );
  };
