import {
  ActivitySchema,
  AnalysisSchema,
  ApiErrorSchema,
  CoverageSchema,
  LatestAnalysisSchema,
  SuggestRequestSchema,
  SuggestionSchema,
} from "@policy-copilot/core";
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

    app.get(
      "/coverage",
      {
        schema: {
          summary: "Every Annex A control's best coverage across all policies' latest analyses",
          response: { 200: CoverageSchema },
        },
      },
      () => analyses.coverage(),
    );

    app.get(
      "/activity",
      {
        schema: {
          summary: "Recent imports, edits and analyses across all policies, newest first",
          querystring: z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }),
          response: { 200: ActivitySchema },
        },
      },
      (request) => analyses.activity(request.query.limit),
    );

    app.post(
      "/documents/:id/suggestions",
      {
        schema: {
          summary: "Draft wording that addresses one control (not stored; the client applies it)",
          params: DocumentParams,
          body: SuggestRequestSchema,
          response: {
            200: SuggestionSchema,
            400: ApiErrorSchema,
            404: ApiErrorSchema,
            502: ApiErrorSchema,
          },
        },
      },
      (request) => analyses.suggest(request.params.id, request.body.controlId),
    );
  };
