import {
  ApiErrorSchema,
  DocumentSummarySchema,
  PolicyDocumentSchema,
  RenameDocumentSchema,
  SaveDocumentSchema,
  UploadResultSchema,
} from "@policy-copilot/core";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { InvalidInputError } from "../errors.ts";
import type { DocumentService } from "../services/documents.ts";

const DocumentParams = z.object({ id: z.string() });

/** An attachment header that survives any title: an ASCII fallback plus the UTF-8 name. */
const contentDisposition = (filename: string) => {
  const ascii = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const utf8 = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
};
const MAX_SAVE_BYTES = 10 * 1024 * 1024;
const errorResponses = { 400: ApiErrorSchema, 404: ApiErrorSchema };

/** HTTP in and out only: parse the request, call the service, pick the status code. */
export const documentRoutes =
  (documents: DocumentService): FastifyPluginAsyncZod =>
  async (app) => {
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
        if (!file)
          throw new InvalidInputError("NO_FILE", "Attach a .docx file in the `file` field.");
        const result = await documents.upload({
          name: file.filename,
          bytes: await file.toBuffer(),
        });
        return reply.code(201).send(result);
      },
    );

    app.get(
      "/documents",
      { schema: { summary: "List documents", response: { 200: z.array(DocumentSummarySchema) } } },
      () => documents.list(),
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
      (request) => documents.get(request.params.id),
    );

    app.put(
      "/documents/:id",
      {
        // A long policy's JSON can pass Fastify's 1 MiB default; match the upload limit.
        bodyLimit: MAX_SAVE_BYTES,
        schema: {
          summary: "Save a document's content; its block index is rebuilt",
          params: DocumentParams,
          body: SaveDocumentSchema,
          response: { 200: PolicyDocumentSchema, ...errorResponses, 409: ApiErrorSchema },
        },
      },
      (request) =>
        documents.save(request.params.id, request.body.content, request.body.baseUpdatedAt),
    );

    app.get(
      "/documents/:id/export.docx",
      {
        // No response schemas: the body is binary, and errors go through the shared handler.
        schema: { summary: "Download the saved policy as a Word document", params: DocumentParams },
      },
      async (request, reply) => {
        const { filename, bytes } = await documents.exportDocx(request.params.id);
        return reply
          .type("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
          .header("Content-Disposition", contentDisposition(filename))
          .send(Buffer.from(bytes));
      },
    );

    app.patch(
      "/documents/:id",
      {
        schema: {
          summary: "Rename a document",
          params: DocumentParams,
          body: RenameDocumentSchema,
          response: { 200: PolicyDocumentSchema, ...errorResponses },
        },
      },
      (request) => documents.rename(request.params.id, request.body.title),
    );

    app.delete(
      "/documents/:id",
      {
        schema: {
          summary: "Delete a document and its analyses",
          params: DocumentParams,
          response: { 204: z.null(), 404: ApiErrorSchema },
        },
      },
      async (request, reply) => {
        await documents.remove(request.params.id);
        return reply.code(204).send(null);
      },
    );
  };
