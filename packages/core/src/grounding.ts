import { isControlId } from "./framework/index.ts";
import type { Block, ModelAnalysis, ModelSuggestion } from "./schemas.ts";

export type GroundedAnalysis = ModelAnalysis & { dropped: number };

/**
 * Keeps only suggestions whose ids exist: control ids in the framework, citations in the
 * document. Returns the survivors and how many suggestions were removed.
 *
 * A mapping is dropped if its control id is unknown, if it cites nothing, or if any citation
 * is not a block in this document (one bad citation means we can't trust the rest). A gap is
 * dropped if its control id is unknown.
 */
export const ground = (analysis: ModelAnalysis, blocks: readonly Block[]): GroundedAnalysis => {
  const blockIds = new Set(blocks.map((b) => b.id));

  const mappings = analysis.mappings.filter(
    (m) =>
      isControlId(m.controlId) &&
      m.citations.length > 0 &&
      m.citations.every((id) => blockIds.has(id)),
  );
  const gaps = analysis.gaps.filter((g) => isControlId(g.controlId));

  const dropped = analysis.mappings.length - mappings.length + (analysis.gaps.length - gaps.length);
  return { mappings, gaps, dropped };
};

/**
 * Why a suggestion can't be applied to this document, or null if it can. The anchor must be a
 * real block, and only paragraphs and list items are rewritten, never headings.
 */
export const checkSuggestion = (
  suggestion: ModelSuggestion,
  blocks: readonly Block[],
): string | null => {
  const anchor = blocks.find((b) => b.id === suggestion.anchorBlockId);
  if (!anchor)
    return `it refers to block ${suggestion.anchorBlockId}, which is not in the document`;
  if (suggestion.kind === "replace" && anchor.type === "heading") return "it rewrites a heading";
  if (suggestion.kind === "replace" && anchor.text.trim() === suggestion.text.trim()) {
    return "it does not change the text";
  }
  return null;
};
