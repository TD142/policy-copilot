import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  AnalysisSchema,
  BlockSchema,
  ControlSchema,
  controls,
  CoverageSchema,
  DocumentSummarySchema,
  searchBlocks,
  sectionsOf,
  SuggestionSchema,
  ThemeSchema,
} from "@policy-copilot/core";
import { z } from "zod";
import type { Services } from "../services/index.ts";

const DocumentId = z.string().describe("A document id from policy_list.");

const SectionSchema = z.object({
  blockId: z.string(),
  level: z.number().int(),
  title: z.string(),
  blockCount: z.number().int(),
});

/** Structured result for clients that read it, plus the same JSON as text for those that don't. */
const result = <T extends Record<string, unknown>>(structuredContent: T) => ({
  structuredContent,
  content: [{ type: "text" as const, text: JSON.stringify(structuredContent, null, 2) }],
});

/**
 * The same document and analysis services as the HTTP API, exposed as MCP tools. Errors (unknown
 * document, failed analysis) come back to the client as tool errors with the service's message.
 */
export const createMcpServer = ({
  documents,
  analyses,
}: Pick<Services, "documents" | "analyses">) => {
  const server = new McpServer({ name: "policy-copilot", version: "0.0.0" });

  server.registerTool(
    "policy_list",
    {
      title: "List policies",
      description:
        "Lists the security policy documents stored in Policy Copilot, newest first. Use the " +
        "returned id with the other policy_* and controls_map tools.",
      outputSchema: { documents: z.array(DocumentSummarySchema) },
      annotations: { readOnlyHint: true },
    },
    async () => result({ documents: await documents.list() }),
  );

  server.registerTool(
    "policy_sections",
    {
      title: "Policy outline",
      description:
        "Returns a policy's headings in order, each with its block id, heading level and how " +
        "many paragraphs and list items sit under it (subsections included). Use it to see how " +
        "a policy is structured before searching or citing it.",
      inputSchema: { documentId: DocumentId },
      outputSchema: { title: z.string(), sections: z.array(SectionSchema) },
      annotations: { readOnlyHint: true },
    },
    async ({ documentId }) => {
      const doc = await documents.get(documentId);
      return result({ title: doc.title, sections: sectionsOf(doc.blocks) });
    },
  );

  server.registerTool(
    "policy_search",
    {
      title: "Search a policy",
      description:
        "Finds the blocks (headings, paragraphs, list items) in one policy whose text contains " +
        "the query, ignoring case. Plain substring match, not semantic search: use short, " +
        "literal phrases such as 'password' or 'multi-factor'. Returns block ids and full text.",
      inputSchema: {
        documentId: DocumentId,
        query: z.string().min(1).describe("Text to look for, e.g. 'leavers'."),
      },
      outputSchema: { matches: z.array(BlockSchema) },
      annotations: { readOnlyHint: true },
    },
    async ({ documentId, query }) => {
      const doc = await documents.get(documentId);
      return result({ matches: searchBlocks(doc.blocks, query) });
    },
  );

  server.registerTool(
    "controls_list",
    {
      title: "List ISO 27001 controls",
      description:
        "Lists ISO/IEC 27001:2022 Annex A controls (id, theme, title), optionally for one " +
        "theme. Titles only; the standard's control text is not included.",
      inputSchema: { theme: ThemeSchema.optional().describe("Only controls in this theme.") },
      outputSchema: { controls: z.array(ControlSchema) },
      annotations: { readOnlyHint: true },
    },
    ({ theme }) => result({ controls: controls.filter((c) => !theme || c.theme === theme) }),
  );

  server.registerTool(
    "policy_coverage",
    {
      title: "Annex A coverage across all policies",
      description:
        "Every Annex A control with its best coverage across all policies' latest analyses: " +
        "'covered', 'partial', 'gap' (a policy's analysis says it is relevant but missing) or " +
        "'unaddressed' (no analysis mentions it), with the policies behind each. Uses stored " +
        "analyses only; each policy is marked 'current', 'stale' (text changed since) or " +
        "'none' (never analysed; run controls_map on it first).",
      outputSchema: CoverageSchema,
      annotations: { readOnlyHint: true },
    },
    async () => result(await analyses.coverage()),
  );

  server.registerTool(
    "controls_map",
    {
      title: "Map a policy to ISO 27001",
      description:
        "Maps a policy to Annex A controls: which controls it covers or partly covers, each " +
        "with a short rationale and the block ids it relies on, plus relevant controls it " +
        "misses (gaps). Every control id and citation has been checked against the framework " +
        "and the document; `dropped` counts suggestions removed by that check. Reuses the " +
        "stored result if the text has not changed, otherwise calls the model (about ten " +
        "seconds).",
      inputSchema: { documentId: DocumentId },
      outputSchema: AnalysisSchema,
      // Not read-only: it calls a paid model and stores the result.
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ documentId }) => result(await analyses.analyse(documentId)),
  );

  server.registerTool(
    "policy_suggest",
    {
      title: "Suggest policy wording for a control",
      description:
        "Drafts wording that would make a policy address one Annex A control: either a rewrite " +
        "of an existing paragraph (kind 'replace', anchorBlockId is the block to rewrite) or a " +
        "new paragraph (kind 'insert', placed after anchorBlockId). Uses the policy's own roles " +
        "and terms. Does not change the document; show the wording to the user. Calls the " +
        "model (a few seconds).",
      inputSchema: {
        documentId: DocumentId,
        controlId: z.string().describe("An Annex A control id, e.g. 'A.5.17'."),
      },
      outputSchema: SuggestionSchema,
      // Calls a paid model, so clients shouldn't treat it as a free read.
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    async ({ documentId, controlId }) => result(await analyses.suggest(documentId, controlId)),
  );

  return server;
};
