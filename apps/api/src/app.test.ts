import { PolicyDocumentSchema, type PolicyDocument, type TipTapNode } from "@policy-copilot/core";
import { readFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.ts";
import { connectDatabase } from "./db/client.ts";
import { documents } from "./db/schema.ts";
import { createAnalysisRepository } from "./repositories/analyses.ts";
import { createDocumentRepository } from "./repositories/documents.ts";
import { createAnalysisService } from "./services/analyses.ts";
import { createDocumentService } from "./services/documents.ts";

const SAMPLE = new URL("../../../samples/access-control.docx", import.meta.url);

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is not set. Run `pnpm db:up` and copy .env.example.");

let database: Awaited<ReturnType<typeof connectDatabase>>;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeAll(async () => {
  database = await connectDatabase(url);
});
afterAll(() => database.close());

beforeEach(async () => {
  await database.db.delete(documents);
  const documentRepository = createDocumentRepository(database.db);
  // These tests never analyse; the analyse route's own tests supply a fake analyser.
  const analyser = {
    model: "unused",
    analyse: () => Promise.reject(new Error("No model calls in these tests.")),
  };
  app = await buildApp({
    services: {
      documents: createDocumentService(documentRepository),
      analyses: createAnalysisService({
        documents: documentRepository,
        analyses: createAnalysisRepository(database.db),
        analyser,
      }),
    },
  });
});
afterEach(() => app.close());

const upload = async (bytes: Uint8Array, filename = "access-control.docx") => {
  const form = new FormData();
  form.append("file", new Blob([bytes]), filename);
  return app.inject({ method: "POST", url: "/documents", payload: form });
};

const uploadSample = async (): Promise<PolicyDocument> => {
  const response = await upload(await readFile(SAMPLE));
  expect(response.statusCode).toBe(201);
  return PolicyDocumentSchema.parse(response.json().document);
};

describe("POST /documents", () => {
  it("imports a .docx and returns the document with its block index", async () => {
    const response = await upload(await readFile(SAMPLE));

    expect(response.statusCode).toBe(201);
    const { document, warnings } = response.json();
    expect(document.title).toBe("Access Control Policy");
    expect(document.blocks[0]).toEqual({
      id: "b-001",
      type: "heading",
      level: 1,
      text: "Access Control Policy",
    });
    expect(warnings).toEqual([]);
  });

  it("rejects a file that is not a .docx", async () => {
    const response = await upload(new TextEncoder().encode("not a zip"), "notes.docx");
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("INVALID_DOCX");
  });

  it("rejects a request with no file", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/documents",
      payload: new FormData(),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toHaveProperty("code");
  });
});

describe("GET /documents", () => {
  it("lists documents without their content", async () => {
    const doc = await uploadSample();
    const response = await app.inject({ method: "GET", url: "/documents" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: doc.id, title: doc.title, createdAt: doc.createdAt, updatedAt: doc.updatedAt },
    ]);
  });
});

describe("GET /documents/:id", () => {
  it("returns the stored document", async () => {
    const doc = await uploadSample();
    const response = await app.inject({ method: "GET", url: `/documents/${doc.id}` });
    expect(response.json()).toEqual(doc);
  });

  it("returns 404 for an unknown id", async () => {
    const response = await app.inject({ method: "GET", url: "/documents/nope" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "No document with id nope." },
    });
  });
});

describe("PUT /documents/:id", () => {
  const edited = (doc: PolicyDocument): TipTapNode => ({
    ...doc.content,
    content: [
      ...(doc.content.content ?? []),
      {
        type: "paragraph",
        attrs: { blockId: "b-999" },
        content: [{ type: "text", text: "Added" }],
      },
    ],
  });

  it("saves content and rebuilds the block index", async () => {
    const doc = await uploadSample();
    const response = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content: edited(doc) },
    });

    expect(response.statusCode).toBe(200);
    const saved = PolicyDocumentSchema.parse(response.json());
    expect(saved.blocks.at(-1)).toEqual({ id: "b-999", type: "paragraph", text: "Added" });
    expect(saved.updatedAt >= doc.updatedAt).toBe(true);

    const reloaded = await app.inject({ method: "GET", url: `/documents/${doc.id}` });
    expect(reloaded.json()).toEqual(saved);
  });

  it("rejects content with duplicate or missing block ids", async () => {
    const doc = await uploadSample();
    const content: TipTapNode = {
      type: "doc",
      content: [
        { type: "paragraph", attrs: { blockId: "b-001" } },
        { type: "paragraph", attrs: { blockId: "b-001" } },
        { type: "paragraph" },
      ],
    };
    const response = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("INVALID_BLOCK_IDS");
  });

  it("rejects a body that is not a TipTap document", async () => {
    const doc = await uploadSample();
    const response = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content: "hello" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 404 for an unknown id", async () => {
    const response = await app.inject({
      method: "PUT",
      url: "/documents/nope",
      payload: { content: { type: "doc", content: [] } },
    });
    expect(response.statusCode).toBe(404);
  });
});

describe("GET /framework", () => {
  it("returns the 93 Annex A controls", async () => {
    const response = await app.inject({ method: "GET", url: "/framework" });
    expect(response.json()).toHaveLength(93);
    expect(response.json()[0]).toEqual({
      id: "A.5.1",
      theme: "Organizational",
      title: "Policies for information security",
    });
  });
});

describe("unknown routes and docs", () => {
  it("answers unknown routes with the error shape", async () => {
    const response = await app.inject({ method: "GET", url: "/nowhere" });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });

  it("serves an OpenAPI spec generated from the Zod schemas", async () => {
    const response = await app.inject({ method: "GET", url: "/docs/json" });
    expect(response.statusCode).toBe(200);
    expect(Object.keys(response.json().paths)).toEqual(
      expect.arrayContaining(["/documents", "/documents/{id}", "/framework"]),
    );
  });
});
