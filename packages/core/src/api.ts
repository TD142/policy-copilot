import { z } from "zod";
import {
  AnalysisSchema,
  CONTROL_ID_PATTERN,
  PolicyDocumentSchema,
  TipTapNodeSchema,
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

export const SaveDocumentSchema = z.object({ content: TipTapNodeSchema });
export type SaveDocument = z.infer<typeof SaveDocumentSchema>;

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
