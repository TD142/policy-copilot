import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { ApiError } from "@policy-copilot/core";
import { AnalysisFailedError } from "@policy-copilot/llm";
import Fastify, { type FastifyError } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { ConflictError, InvalidInputError, NotFoundError } from "./errors.ts";
import { activityRoutes } from "./routes/activity.ts";
import { analysisRoutes } from "./routes/analyses.ts";
import { documentRoutes } from "./routes/documents.ts";
import { frameworkRoutes } from "./routes/framework.ts";
import type { Services } from "./services/index.ts";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const apiError = (code: string, message: string): ApiError => ({ error: { code, message } });

export const buildApp = async ({
  services,
  logger = false,
}: {
  services: Services;
  logger?: boolean;
}) => {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
  await app.register(swagger, {
    openapi: { info: { title: "Policy Copilot API", version: "0.0.0" } },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  // Set before the routes are registered so every route plugin inherits it.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.code(400).send(apiError("VALIDATION_ERROR", error.message));
    }
    if (error instanceof InvalidInputError) {
      return reply.code(400).send(apiError(error.code, error.message));
    }
    if (error instanceof NotFoundError) {
      return reply.code(404).send(apiError("NOT_FOUND", error.message));
    }
    if (error instanceof ConflictError) {
      return reply.code(409).send(apiError("CONFLICT", error.message));
    }
    if (error instanceof AnalysisFailedError) {
      request.log.warn(error);
      return reply.code(502).send(apiError("ANALYSIS_FAILED", error.message));
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply.code(error.statusCode).send(apiError(error.code, error.message));
    }
    request.log.error(error);
    return reply.code(500).send(apiError("INTERNAL", "Something went wrong."));
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send(apiError("NOT_FOUND", `No route for ${request.method} ${request.url}.`)),
  );

  await app.register(documentRoutes(services.documents));
  await app.register(analysisRoutes(services.analyses));
  await app.register(activityRoutes(services.activity));
  await app.register(frameworkRoutes);

  return app;
};
