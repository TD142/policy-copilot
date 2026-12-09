import { ControlSchema, controls } from "@policy-copilot/core";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

export const frameworkRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/framework",
    {
      schema: {
        summary: "ISO/IEC 27001:2022 Annex A controls",
        response: { 200: z.array(ControlSchema) },
      },
    },
    () => [...controls],
  );
};
