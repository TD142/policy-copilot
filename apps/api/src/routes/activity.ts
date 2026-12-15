import { ActivitySchema } from "@policy-copilot/core";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { ActivityService } from "../services/activity.ts";

export const activityRoutes =
  (activity: ActivityService): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/activity",
      {
        schema: {
          summary: "Recent imports, edits and analyses across all policies, newest first",
          querystring: z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }),
          response: { 200: ActivitySchema },
        },
      },
      (request) => activity.recent(request.query.limit),
    );
  };
