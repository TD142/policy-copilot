import { z } from "zod";

export const BLOCK_ID_PATTERN = /^b-\d{3,}$/;
export const CONTROL_ID_PATTERN = /^A\.[5-8]\.\d{1,2}$/;

export const ThemeSchema = z.enum(["Organizational", "People", "Physical", "Technological"]);
export type Theme = z.infer<typeof ThemeSchema>;

export const ControlSchema = z.object({
  id: z.string().regex(CONTROL_ID_PATTERN),
  theme: ThemeSchema,
  title: z.string().min(1),
});
export type Control = z.infer<typeof ControlSchema>;

export const BlockIdSchema = z.string().regex(BLOCK_ID_PATTERN);

export const BlockSchema = z.object({
  id: BlockIdSchema,
  type: z.enum(["heading", "paragraph", "listItem"]),
  level: z.number().int().min(1).optional(),
  text: z.string(),
});
export type Block = z.infer<typeof BlockSchema>;

export type TipTapNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
};

export const TipTapNodeSchema: z.ZodType<TipTapNode> = z.lazy(() =>
  z.object({
    type: z.string(),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(TipTapNodeSchema).optional(),
    marks: z
      .array(z.object({ type: z.string(), attrs: z.record(z.string(), z.unknown()).optional() }))
      .optional(),
    text: z.string().optional(),
  }),
);

export const PolicyDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: TipTapNodeSchema,
  blocks: z.array(BlockSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PolicyDocument = z.infer<typeof PolicyDocumentSchema>;

export const MappingSchema = z.object({
  controlId: z.string(),
  coverage: z.enum(["covered", "partial"]),
  rationale: z.string().min(1),
  citations: z.array(z.string()),
});
export type Mapping = z.infer<typeof MappingSchema>;

export const GapSchema = z.object({
  controlId: z.string(),
  reason: z.string().min(1),
});
export type Gap = z.infer<typeof GapSchema>;

/** What the model returns, before grounding. Ids are unchecked strings on purpose. */
export const ModelAnalysisSchema = z.object({
  mappings: z.array(MappingSchema),
  gaps: z.array(GapSchema),
});
export type ModelAnalysis = z.infer<typeof ModelAnalysisSchema>;

export const AnalysisSchema = ModelAnalysisSchema.extend({
  documentId: z.string().min(1),
  dropped: z.number().int().min(0),
  model: z.string().min(1),
  createdAt: z.iso.datetime(),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

/**
 * What the model proposes for one control: a new paragraph after `anchorBlockId` ("insert"), or
 * new wording for that block ("replace"). The anchor is unchecked until `checkSuggestion`.
 */
export const ModelSuggestionSchema = z.object({
  kind: z.enum(["insert", "replace"]),
  anchorBlockId: z.string(),
  text: z.string().min(1),
  rationale: z.string().min(1),
});
export type ModelSuggestion = z.infer<typeof ModelSuggestionSchema>;

export const SuggestionSchema = ModelSuggestionSchema.extend({
  controlId: z.string().regex(CONTROL_ID_PATTERN),
  model: z.string().min(1),
});
export type Suggestion = z.infer<typeof SuggestionSchema>;
