import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { AnalysisService } from "../services/analyses.ts";

/**
 * TODO(Tom): POST /documents/:id/analyse → Analysis (SPEC §8), plus its tests.
 * Call `analyses.analyse(id)`. Errors it can throw, already mapped in app.ts:
 * NotFoundError → 404, AnalysisFailedError → 502. Tests can pass a fake `analyser` to
 * createAnalysisService so no real model calls run.
 */
export const analysisRoutes =
  (analyses: AnalysisService): FastifyPluginAsyncZod =>
  async () => {
    void analyses;
  };
