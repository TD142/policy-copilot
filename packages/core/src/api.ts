import { z } from "zod";
import {
  AnalysisSchema,
  CONTROL_ID_PATTERN,
  PolicyDocumentSchema,
  TipTapNodeSchema,
  type TipTapNode,
} from "./schemas.ts";

export const DocumentSummarySchema = PolicyDocumentSchema.pick({
  id: true,
  title: true,
  createdAt: true,
  updatedAt: true,
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

export const UploadResultSchema = z.object({
  document: PolicyDocumentSchema,
  /** What the importer left out or simplified. The upload still succeeded. */
  warnings: z.array(z.string()),
});
export type UploadResult = z.infer<typeof UploadResultSchema>;

/** Deeper than any real document; checked before parsing, which recurses once per level. */
export const MAX_DOCUMENT_DEPTH = 64;

const depthOf = (value: unknown): number => {
  let deepest = 0;
  const stack: [unknown, number][] = [[value, 1]];
  while (stack.length) {
    const [node, depth] = stack.pop() as [unknown, number];
    deepest = Math.max(deepest, depth);
    if (deepest > MAX_DOCUMENT_DEPTH) return deepest;
    const content = (node as { content?: unknown } | null)?.content;
    if (Array.isArray(content)) for (const child of content) stack.push([child, depth + 1]);
  }
  return deepest;
};

/** What the editor and the importer produce; anything else is refused on save. */
const NODE_TYPES = new Set([
  "doc",
  "paragraph",
  "heading",
  "text",
  "hardBreak",
  "pageBreak",
  "bulletList",
  "orderedList",
  "listItem",
  "table",
  "tableRow",
  "tableCell",
  "tableHeader",
  "blockquote",
  "codeBlock",
  "horizontalRule",
]);
const MARK_TYPES = new Set(["bold", "italic", "underline", "strike", "code", "link"]);

/** The first node or mark type the app doesn't support, or null if there is none. */
const unsupportedType = (node: TipTapNode): string | null => {
  if (!NODE_TYPES.has(node.type)) return node.type;
  const mark = node.marks?.find((m) => !MARK_TYPES.has(m.type));
  if (mark) return mark.type;
  for (const child of node.content ?? []) {
    const found = unsupportedType(child);
    if (found) return found;
  }
  return null;
};

export const SaveDocumentSchema = z.object({
  content: z
    .unknown()
    .refine((value) => depthOf(value) <= MAX_DOCUMENT_DEPTH, {
      message: `The document is nested more than ${MAX_DOCUMENT_DEPTH} levels deep.`,
    })
    .pipe(TipTapNodeSchema)
    .refine((node) => node.type === "doc", { message: "The content must be a doc node." })
    .superRefine((node, ctx) => {
      const type = unsupportedType(node);
      if (type) ctx.addIssue({ code: "custom", message: `Unsupported content type "${type}".` });
    }),
  /** The `updatedAt` the client last loaded; the save is refused if the document has changed since. */
  baseUpdatedAt: z.iso.datetime(),
});
export type SaveDocument = z.infer<typeof SaveDocumentSchema>;

export const RenameDocumentSchema = z.object({ title: z.string().trim().min(1).max(200) });
export type RenameDocument = z.infer<typeof RenameDocumentSchema>;

/** The most recent analysis, and whether it was made from the document's current text. */
export const LatestAnalysisSchema = z.object({
  analysis: AnalysisSchema.nullable(),
  current: z.boolean(),
});
export type LatestAnalysis = z.infer<typeof LatestAnalysisSchema>;

export const SuggestRequestSchema = z.object({ controlId: z.string().regex(CONTROL_ID_PATTERN) });
export type SuggestRequest = z.infer<typeof SuggestRequestSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
