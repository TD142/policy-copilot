import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Coverage, ModelAnalysis } from "@policy-copilot/core";
import { AnalysisFailedError } from "@policy-copilot/llm";
import { readFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectDatabase } from "../db/client.ts";
import { documents } from "../db/schema.ts";
import { createAnalysisRepository } from "../repositories/analyses.ts";
import { createDocumentRepository } from "../repositories/documents.ts";
import { createAnalysisService } from "../services/analyses.ts";
import { createDocumentService } from "../services/documents.ts";
import { createMcpServer } from "./server.ts";

const SAMPLE = new URL("../../../../samples/access-control.docx", import.meta.url);

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is not set. Run `pnpm db:up` and copy .env.example.");

const answer: ModelAnalysis = {
  mappings: [
    { controlId: "A.5.15", coverage: "covered", rationale: "Sets rules.", citations: ["b-002"] },
  ],
  gaps: [],
};

let database: Awaited<ReturnType<typeof connectDatabase>>;
let client: Client;
let documentId: string;
const analyse = vi.fn();
const suggest = vi.fn();

beforeAll(async () => {
  database = await connectDatabase(url);
});
afterAll(() => database.close());

beforeEach(async () => {
  await database.db.delete(documents);
  const documentRepository = createDocumentRepository(database.db);
  const documentService = createDocumentService(documentRepository);
  analyse.mockReset().mockResolvedValue({ analysis: answer, model: "fake-model" });
  suggest.mockReset().mockResolvedValue({
    suggestion: { kind: "insert", anchorBlockId: "b-026", text: "New.", rationale: "Why." },
    model: "fake-model",
  });

  const server = createMcpServer({
    documents: documentService,
    analyses: createAnalysisService({
      documents: documentRepository,
      analyses: createAnalysisRepository(database.db),
      analyser: { model: "fake-model", analyse, suggest },
    }),
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  const { document } = await documentService.upload({
    name: "access-control.docx",
    bytes: await readFile(SAMPLE),
  });
  documentId = document.id;
});
afterEach(() => client.close());

const call = (name: string, args: Record<string, unknown> = {}) =>
  client.callTool({ name, arguments: args });

describe("MCP server", () => {
  it("offers seven tools, marking the two that call the model as not read-only", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "controls_list",
      "controls_map",
      "policy_coverage",
      "policy_list",
      "policy_search",
      "policy_sections",
      "policy_suggest",
    ]);
    expect(tools.every((t) => t.description && t.outputSchema)).toBe(true);
    const readOnly = tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name);
    expect(readOnly.sort()).toEqual([
      "controls_list",
      "policy_coverage",
      "policy_list",
      "policy_search",
      "policy_sections",
    ]);
  });

  it("policy_list returns stored documents", async () => {
    const result = await call("policy_list");
    expect(result.structuredContent).toEqual({
      documents: [expect.objectContaining({ id: documentId, title: "Access Control Policy" })],
    });
  });

  it("policy_sections returns the outline", async () => {
    const result = await call("policy_sections", { documentId });
    const { title, sections } = result.structuredContent as {
      title: string;
      sections: { blockId: string; title: string }[];
    };
    expect(title).toBe("Access Control Policy");
    expect(sections[0]).toMatchObject({ blockId: "b-001", title: "Access Control Policy" });
    expect(sections.map((s) => s.title)).toContain("1. Purpose");
  });

  it("policy_search finds blocks by text, ignoring case", async () => {
    const result = await call("policy_search", { documentId, query: "LEAST PRIVILEGE" });
    const { matches } = result.structuredContent as { matches: { text: string }[] };
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((m) => m.text.toLowerCase().includes("least privilege"))).toBe(true);
  });

  it("controls_list filters by theme", async () => {
    const result = await call("controls_list", { theme: "Physical" });
    const { controls } = result.structuredContent as { controls: { theme: string }[] };
    expect(controls).toHaveLength(14);
    expect(controls.every((c) => c.theme === "Physical")).toBe(true);
  });

  it("controls_map returns the grounded analysis", async () => {
    const result = await call("controls_map", { documentId });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      documentId,
      mappings: answer.mappings,
      dropped: 0,
      model: "fake-model",
    });
  });

  it("policy_coverage combines stored analyses", async () => {
    await call("controls_map", { documentId });
    const result = await call("policy_coverage");
    const coverage = result.structuredContent as Coverage;
    expect(coverage.policies).toEqual([
      {
        id: documentId,
        title: "Access Control Policy",
        analysis: "current",
        analysedAt: expect.any(String),
      },
    ]);
    expect(coverage.controls.find((c) => c.controlId === "A.5.15")?.status).toBe("covered");
    expect(coverage.totals.covered).toBe(1);
  });

  it("policy_suggest returns a checked suggestion", async () => {
    const result = await call("policy_suggest", { documentId, controlId: "A.8.3" });
    expect(result.structuredContent).toMatchObject({
      kind: "insert",
      anchorBlockId: "b-026",
      controlId: "A.8.3",
    });
  });

  it("reports an unknown document as a tool error", async () => {
    const result = await call("policy_sections", { documentId: "nope" });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain("No document with id nope.");
  });

  it("reports a failed analysis as a tool error", async () => {
    analyse.mockRejectedValue(new AnalysisFailedError("The model declined."));
    const result = await call("controls_map", { documentId });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain("The model declined.");
  });

  it("rejects invalid input", async () => {
    const result = await call("controls_list", { theme: "Martian" });
    expect(result.isError).toBe(true);
  });
});
