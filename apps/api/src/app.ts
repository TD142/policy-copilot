import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
  ApiErrorSchema,
  ControlSchema,
  controls,
  deriveBlocks,
  DocumentSummarySchema,
  findBlockIdProblems,
  PolicyDocumentSchema,
  SaveDocumentSchema,
  UploadResultSchema,
  type ApiError,
} from "@policy-copilot/core";
import { ImportError, importDocx } from "@policy-copilot/importer";
import Fastify, { type FastifyError } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { z } from "zod";
import type { Store } from "./store.ts";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** An error with an HTTP status and a stable code for clients. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const apiError = (code: string, message: string): ApiError => ({ error: { code, message } });

const DocumentParams = z.object({ id: z.string() });
const errorResponses = { 400: ApiErrorSchema, 404: ApiErrorSchema };

export const buildApp = async ({ store, logger = false }: { store: Store; logger?: boolean }) => {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
  await app.register(swagger, {
    openapi: { info: { title: "Policy Copilot API", version: "0.0.0" } },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.code(400).send(apiError("VALIDATION_ERROR", error.message));
    }
    if (error instanceof HttpError) {
      return reply.code(error.status).send(apiError(error.code, error.message));
    }
    if (error instanceof ImportError) {
      return reply.code(400).send(apiError("INVALID_DOCX", error.message));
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

  const getOr404 = (id: string) => {
    const doc = store.get(id);
    if (!doc) throw new HttpError(404, "NOT_FOUND", `No document with id ${id}.`);
    return doc;
  };

  app.post(
    "/documents",
    {
      schema: {
        summary: "Upload a .docx policy (multipart field `file`)",
        consumes: ["multipart/form-data"],
        response: { 201: UploadResultSchema, 400: ApiErrorSchema, 413: ApiErrorSchema },
      },
    },
    async (request, reply) => {
      const file = await request.file();
      if (!file) throw new HttpError(400, "NO_FILE", "Attach a .docx file in the `file` field.");
      const source = await file.toBuffer();
      const imported = await importDocx(source);

      const document = store.create({
        title: imported.title ?? file.filename.replace(/\.docx$/i, ""),
        content: imported.content,
        blocks: imported.blocks,
        source,
        sourceName: file.filename,
      });
      return reply.code(201).send({ document, warnings: imported.warnings });
    },
  );

  app.get(
    "/documents",
    { schema: { summary: "List documents", response: { 200: z.array(DocumentSummarySchema) } } },
    () => store.list(),
  );

  app.get(
    "/documents/:id",
    {
      schema: {
        summary: "Get a document",
        params: DocumentParams,
        response: { 200: PolicyDocumentSchema, ...errorResponses },
      },
    },
    (request) => getOr404(request.params.id),
  );

  app.put(
    "/documents/:id",
    {
      schema: {
        summary: "Save a document's content; its block index is rebuilt",
        params: DocumentParams,
        body: SaveDocumentSchema,
        response: { 200: PolicyDocumentSchema, ...errorResponses },
      },
    },
    (request) => {
      const { content } = request.body;
      const problems = findBlockIdProblems(content);
      if (problems.length) throw new HttpError(400, "INVALID_BLOCK_IDS", problems.join(" "));
      const doc = store.update(request.params.id, content, deriveBlocks(content));
      if (!doc) throw new HttpError(404, "NOT_FOUND", `No document with id ${request.params.id}.`);
      return doc;
    },
  );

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

  return app;
};
