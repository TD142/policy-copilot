import {
  ActivitySchema,
  type Coverage,
  CoverageSchema,
  PolicyDocumentSchema,
  type ModelAnalysis,
  type ModelSuggestion,
  type PolicyDocument,
  type TipTapNode,
} from "@policy-copilot/core";
import { importDocx } from "@policy-copilot/importer";
import { readFile } from "node:fs/promises";
import { AnalysisFailedError, type AnalysisInput, type SuggestionInput } from "@policy-copilot/llm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.ts";
import { connectDatabase } from "./db/client.ts";
import { analyses, documents } from "./db/schema.ts";
import { createAnalysisRepository } from "./repositories/analyses.ts";
import { createDocumentRepository } from "./repositories/documents.ts";
import { createActivityService } from "./services/activity.ts";
import { createAnalysisService } from "./services/analyses.ts";
import { createDocumentService } from "./services/documents.ts";

const SAMPLE = new URL("../../../samples/access-control.docx", import.meta.url);

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is not set. Run `pnpm db:up` and copy .env.example.");

let database: Awaited<ReturnType<typeof connectDatabase>>;
let app: Awaited<ReturnType<typeof buildApp>>;

// Stand in for the model. They fail by default; the analyse and suggest tests give answers.
const analyse =
  vi.fn<(input: AnalysisInput) => Promise<{ analysis: ModelAnalysis; model: string }>>();
const suggest =
  vi.fn<(input: SuggestionInput) => Promise<{ suggestion: ModelSuggestion; model: string }>>();

beforeAll(async () => {
  database = await connectDatabase(url);
});
afterAll(() => database.close());

beforeEach(async () => {
  await database.db.delete(documents);
  const documentRepository = createDocumentRepository(database.db);
  const analysisRepository = createAnalysisRepository(database.db);
  analyse.mockReset().mockRejectedValue(new Error("No model calls in these tests."));
  suggest.mockReset().mockRejectedValue(new Error("No model calls in these tests."));
  const analyser = { model: "fake-model", analyse, suggest };
  app = await buildApp({
    services: {
      documents: createDocumentService(documentRepository),
      analyses: createAnalysisService({
        documents: documentRepository,
        analyses: analysisRepository,
        analyser,
      }),
      activity: createActivityService({
        documents: documentRepository,
        analyses: analysisRepository,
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
      payload: { content: edited(doc), baseUpdatedAt: doc.updatedAt },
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
      payload: { content, baseUpdatedAt: doc.updatedAt },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("INVALID_BLOCK_IDS");
  });

  it("rejects a body that is not a TipTap document", async () => {
    const doc = await uploadSample();
    const response = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content: "hello", baseUpdatedAt: doc.updatedAt },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("refuses a save based on an older version, so another tab's work isn't overwritten", async () => {
    const doc = await uploadSample();
    const first = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content: edited(doc), baseUpdatedAt: doc.updatedAt },
    });
    expect(first.statusCode).toBe(200);

    const second = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content: doc.content, baseUpdatedAt: doc.updatedAt },
    });

    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("CONFLICT");
    const stored = await app.inject({ method: "GET", url: `/documents/${doc.id}` });
    expect(stored.json()).toEqual(first.json());
  });

  it("accepts a document larger than Fastify's default 1 MiB body limit", async () => {
    const doc = await uploadSample();
    const paragraphs = Array.from({ length: 3000 }, (_, i) => ({
      type: "paragraph",
      attrs: { blockId: `b-${String(i + 1).padStart(4, "0")}` },
      content: [
        { type: "text", text: "Access is reviewed every quarter by the owner. ".repeat(8) },
      ],
    }));
    const response = await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content: { type: "doc", content: paragraphs }, baseUpdatedAt: doc.updatedAt },
    });
    expect(response.statusCode).toBe(200);
  });

  it("rejects node and mark types the app does not support", async () => {
    const doc = await uploadSample();
    const put = (content: unknown) =>
      app.inject({
        method: "PUT",
        url: `/documents/${doc.id}`,
        payload: { content, baseUpdatedAt: doc.updatedAt },
      });
    const paragraph = (text: TipTapNode) => ({
      type: "doc",
      content: [{ type: "paragraph", attrs: { blockId: "b-001" }, content: [text] }],
    });

    const iframe = await put({ type: "doc", content: [{ type: "iframe" }] });
    const mark = await put(paragraph({ type: "text", text: "x", marks: [{ type: "script" }] }));

    expect(iframe.statusCode).toBe(400);
    expect(iframe.json().error.message).toContain('"iframe"');
    expect(mark.statusCode).toBe(400);
    expect(mark.json().error.message).toContain('"script"');
  });

  it("rejects content nested too deeply, or not rooted in a doc node", async () => {
    const doc = await uploadSample();
    let deep: TipTapNode = { type: "paragraph" };
    for (let i = 0; i < 1000; i++) deep = { type: "blockquote", content: [deep] };
    const put = (content: unknown) =>
      app.inject({
        method: "PUT",
        url: `/documents/${doc.id}`,
        payload: { content, baseUpdatedAt: doc.updatedAt },
      });

    const tooDeep = await put({ type: "doc", content: [deep] });
    const notDoc = await put({ type: "paragraph" });

    expect(tooDeep.statusCode).toBe(400);
    expect(tooDeep.json().error.code).toBe("VALIDATION_ERROR");
    expect(notDoc.statusCode).toBe(400);
  });

  it("returns 404 for an unknown id", async () => {
    const response = await app.inject({
      method: "PUT",
      url: "/documents/nope",
      payload: { content: { type: "doc", content: [] }, baseUpdatedAt: new Date().toISOString() },
    });
    expect(response.statusCode).toBe(404);
  });
});

describe("PATCH /documents/:id", () => {
  const rename = (id: string, payload: { title: string }) =>
    app.inject({ method: "PATCH", url: `/documents/${id}`, payload });

  it("renames, trimming the title and leaving the content and version alone", async () => {
    const doc = await uploadSample();
    const response = await rename(doc.id, { title: "  Access Policy v2 " });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ...doc, title: "Access Policy v2" });
  });

  it("rejects an empty title and an unknown document", async () => {
    const doc = await uploadSample();
    expect((await rename(doc.id, { title: "   " })).statusCode).toBe(400);
    expect((await rename("nope", { title: "X" })).statusCode).toBe(404);
  });
});

describe("GET /documents/:id/export.docx", () => {
  it("returns the saved content as a .docx that imports back to the same blocks", async () => {
    const doc = await uploadSample();
    await app.inject({
      method: "PATCH",
      url: `/documents/${doc.id}`,
      payload: { title: "Accès “policy” (v2)" },
    });

    const response = await app.inject({ method: "GET", url: `/documents/${doc.id}/export.docx` });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(response.headers["content-disposition"]).toBe(
      `attachment; filename="Acc_s _policy_ (v2).docx"; ` +
        `filename*=UTF-8''Acc%C3%A8s%20%E2%80%9Cpolicy%E2%80%9D%20%28v2%29.docx`,
    );
    const reimported = await importDocx(response.rawPayload);
    expect(reimported.blocks).toEqual(doc.blocks);
  });

  it("returns 404 for an unknown document", async () => {
    const response = await app.inject({ method: "GET", url: "/documents/nope/export.docx" });
    expect(response.statusCode).toBe(404);
  });
});

describe("DELETE /documents/:id", () => {
  it("deletes the document and its analyses", async () => {
    analyse.mockResolvedValue({ analysis: { mappings: [], gaps: [] }, model: "fake-model" });
    const doc = await uploadSample();
    await app.inject({ method: "POST", url: `/documents/${doc.id}/analyse` });

    const response = await app.inject({ method: "DELETE", url: `/documents/${doc.id}` });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect((await app.inject({ method: "GET", url: `/documents/${doc.id}` })).statusCode).toBe(404);
    expect(await database.db.select().from(analyses)).toEqual([]);
  });

  it("returns 404 for an unknown document", async () => {
    const response = await app.inject({ method: "DELETE", url: "/documents/nope" });
    expect(response.statusCode).toBe(404);
  });
});

describe("POST /documents/:id/analyse", () => {
  const answer: ModelAnalysis = {
    mappings: [
      {
        controlId: "A.5.15",
        coverage: "covered",
        rationale: "Sets the access control rules.",
        citations: ["b-002"],
      },
      { controlId: "A.5.99", coverage: "partial", rationale: "Invented.", citations: ["b-002"] },
    ],
    gaps: [{ controlId: "A.8.24", reason: "No cryptography rules." }],
  };

  const analyseDoc = (id: string) =>
    app.inject({ method: "POST", url: `/documents/${id}/analyse` });

  it("returns the grounded analysis, with invented suggestions dropped", async () => {
    analyse.mockResolvedValue({ analysis: answer, model: "fake-model" });
    const doc = await uploadSample();

    const response = await analyseDoc(doc.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      documentId: doc.id,
      mappings: [answer.mappings[0]],
      gaps: answer.gaps,
      dropped: 1,
      model: "fake-model",
      createdAt: expect.any(String),
    });
    expect(analyse).toHaveBeenCalledWith({ title: doc.title, blocks: doc.blocks });
  });

  it("reuses the stored analysis when the text has not changed", async () => {
    analyse.mockResolvedValue({ analysis: answer, model: "fake-model" });
    const doc = await uploadSample();

    const first = await analyseDoc(doc.id);
    const second = await analyseDoc(doc.id);

    expect(second.json()).toEqual(first.json());
    expect(analyse).toHaveBeenCalledTimes(1);
  });

  it("returns 404 for an unknown document without calling the model", async () => {
    const response = await analyseDoc("nope");
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
    expect(analyse).not.toHaveBeenCalled();
  });

  it("reports the latest analysis and whether the text has changed since", async () => {
    analyse.mockResolvedValue({ analysis: answer, model: "fake-model" });
    const doc = await uploadSample();
    const latest = () => app.inject({ method: "GET", url: `/documents/${doc.id}/analysis` });

    expect((await latest()).json()).toEqual({ analysis: null, current: false });

    const analysed = (await analyseDoc(doc.id)).json();
    expect((await latest()).json()).toEqual({ analysis: analysed, current: true });

    const content: TipTapNode = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { blockId: "b-001" },
          content: [{ type: "text", text: "New" }],
        },
      ],
    };
    await app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content, baseUpdatedAt: doc.updatedAt },
    });
    expect((await latest()).json()).toEqual({ analysis: analysed, current: false });
    expect(analyse).toHaveBeenCalledTimes(1);
  });

  it("returns 502 when the model cannot produce an analysis", async () => {
    analyse.mockRejectedValue(new AnalysisFailedError("The model declined."));
    const doc = await uploadSample();

    const response = await analyseDoc(doc.id);

    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: { code: "ANALYSIS_FAILED", message: "The model declined." },
    });
  });
});

describe("POST /documents/:id/suggestions", () => {
  const suggestFor = (id: string, controlId: string) =>
    app.inject({ method: "POST", url: `/documents/${id}/suggestions`, payload: { controlId } });
  const insert: ModelSuggestion = {
    kind: "insert",
    anchorBlockId: "b-026",
    text: "Access to application functions is restricted by role.",
    rationale: "Adds information access restriction.",
  };

  it("returns a checked suggestion for the control", async () => {
    suggest.mockResolvedValue({ suggestion: insert, model: "fake-model" });
    const doc = await uploadSample();

    const response = await suggestFor(doc.id, "A.8.3");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ...insert, controlId: "A.8.3", model: "fake-model" });
    const input = suggest.mock.calls[0]?.[0];
    expect(input?.control.id).toBe("A.8.3");
    expect(input?.current).toBeUndefined();
  });

  it("tells the model what the current analysis says about a partly covered control", async () => {
    const partial = {
      controlId: "A.5.17",
      coverage: "partial" as const,
      rationale: "No compromise procedure.",
      citations: ["b-023"],
    };
    analyse.mockResolvedValue({ analysis: { mappings: [partial], gaps: [] }, model: "fake-model" });
    suggest.mockResolvedValue({
      suggestion: { ...insert, kind: "replace", anchorBlockId: "b-023" },
      model: "fake-model",
    });
    const doc = await uploadSample();
    await app.inject({ method: "POST", url: `/documents/${doc.id}/analyse` });

    await suggestFor(doc.id, "A.5.17");

    expect(suggest.mock.calls[0]?.[0].current).toEqual(partial);
  });

  it("returns 502 when the suggestion points at a block that does not exist", async () => {
    suggest.mockResolvedValue({
      suggestion: { ...insert, anchorBlockId: "b-999" },
      model: "fake-model",
    });
    const doc = await uploadSample();

    const response = await suggestFor(doc.id, "A.8.3");

    expect(response.statusCode).toBe(502);
    expect(response.json().error.message).toMatch(/b-999/);
  });

  it("rejects a control that is not in Annex A", async () => {
    const doc = await uploadSample();
    const unknown = await suggestFor(doc.id, "A.5.99");
    const malformed = await suggestFor(doc.id, "nonsense");

    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().error.code).toBe("UNKNOWN_CONTROL");
    expect(malformed.statusCode).toBe(400);
    expect(suggest).not.toHaveBeenCalled();
  });
});

describe("GET /activity", () => {
  it("lists analyses and imports across policies, newest first", async () => {
    const first = await uploadSample();
    const second = await uploadSample();
    analyse.mockResolvedValueOnce({
      analysis: {
        mappings: [
          { controlId: "A.5.15", coverage: "covered", rationale: "Stated.", citations: ["b-002"] },
        ],
        gaps: [{ controlId: "A.5.18", reason: "Not covered." }],
      },
      model: "fake-model",
    });
    await app.inject({ method: "POST", url: `/documents/${first.id}/analyse` });

    const response = await app.inject({ method: "GET", url: "/activity?limit=5" });
    expect(response.statusCode).toBe(200);
    const items = ActivitySchema.parse(response.json());
    expect(items.map((i) => [i.kind, i.documentId])).toEqual([
      ["analysed", first.id],
      ["imported", second.id],
      ["imported", first.id],
    ]);
    expect(items[0]).toMatchObject({ covered: 1, partial: 0, gaps: 1 });
  });

  it("rejects a limit outside 1 to 50", async () => {
    const response = await app.inject({ method: "GET", url: "/activity?limit=500" });
    expect(response.statusCode).toBe(400);
  });
});

describe("GET /coverage", () => {
  const coverage = async () => {
    const response = await app.inject({ method: "GET", url: "/coverage" });
    expect(response.statusCode).toBe(200);
    return CoverageSchema.parse(response.json());
  };
  const row = (result: Coverage, controlId: string) =>
    result.controls.find((c) => c.controlId === controlId);
  const addParagraph = (doc: PolicyDocument) => {
    const content = structuredClone(doc.content);
    content.content?.push({
      type: "paragraph",
      attrs: { blockId: "b-999" },
      content: [{ type: "text", text: "A new paragraph." }],
    });
    return app.inject({
      method: "PUT",
      url: `/documents/${doc.id}`,
      payload: { content, baseUpdatedAt: doc.updatedAt },
    });
  };

  it("combines each policy's latest analysis without calling the model", async () => {
    const analysed = await uploadSample();
    const unanalysed = await uploadSample();
    analyse.mockResolvedValueOnce({
      analysis: {
        mappings: [
          { controlId: "A.5.15", coverage: "partial", rationale: "Old.", citations: ["b-002"] },
        ],
        gaps: [],
      },
      model: "fake-model",
    });
    await app.inject({ method: "POST", url: `/documents/${analysed.id}/analyse` });

    // Changing the text and analysing again: only the newer result counts.
    expect((await addParagraph(analysed)).statusCode).toBe(200);
    analyse.mockResolvedValueOnce({
      analysis: {
        mappings: [
          { controlId: "A.5.15", coverage: "covered", rationale: "New.", citations: ["b-002"] },
        ],
        gaps: [{ controlId: "A.8.24", reason: "No cryptography rules." }],
      },
      model: "fake-model",
    });
    await app.inject({ method: "POST", url: `/documents/${analysed.id}/analyse` });
    analyse.mockClear();

    const result = await coverage();

    expect(row(result, "A.5.15")).toEqual({
      controlId: "A.5.15",
      status: "covered",
      coveredBy: [{ documentId: analysed.id, coverage: "covered" }],
      gapIn: [],
    });
    expect(row(result, "A.8.24")?.status).toBe("gap");
    expect(result.policies).toEqual(
      expect.arrayContaining([
        {
          id: analysed.id,
          title: analysed.title,
          analysis: "current",
          analysedAt: expect.any(String),
        },
        { id: unanalysed.id, title: unanalysed.title, analysis: "none", analysedAt: null },
      ]),
    );
    expect(analyse).not.toHaveBeenCalled();
  });

  it("flags an analysis whose policy has changed since", async () => {
    analyse.mockResolvedValue({ analysis: { mappings: [], gaps: [] }, model: "fake-model" });
    const doc = await uploadSample();
    await app.inject({ method: "POST", url: `/documents/${doc.id}/analyse` });
    await addParagraph(doc);

    expect((await coverage()).policies).toEqual([
      { id: doc.id, title: doc.title, analysis: "stale", analysedAt: expect.any(String) },
    ]);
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
      expect.arrayContaining([
        "/documents",
        "/documents/{id}",
        "/documents/{id}/analyse",
        "/activity",
        "/framework",
      ]),
    );
  });
});
