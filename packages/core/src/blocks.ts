import { BLOCK_ID_PATTERN, type Block, type ModelSuggestion, type TipTapNode } from "./schemas.ts";

const textOf = (node: TipTapNode): string =>
  node.type === "hardBreak" ? "\n" : (node.text ?? "") + (node.content ?? []).map(textOf).join("");

/**
 * The plain-text index of a document: one entry per paragraph or heading that has a block id
 * and some text, in document order. Paragraphs inside list items are typed `listItem`.
 */
export const deriveBlocks = (doc: TipTapNode): Block[] => {
  const blocks: Block[] = [];

  const walk = (node: TipTapNode, inList: boolean): void => {
    const id = node.attrs?.blockId;
    if ((node.type === "paragraph" || node.type === "heading") && typeof id === "string") {
      const text = textOf(node).trim();
      if (!text) return;
      if (node.type === "heading") {
        blocks.push({ id, type: "heading", level: Number(node.attrs?.level), text });
      } else {
        blocks.push({ id, type: inList ? "listItem" : "paragraph", text });
      }
      return;
    }
    for (const child of node.content ?? []) walk(child, inList || node.type === "listItem");
  };

  walk(doc, false);
  return blocks;
};

/**
 * What is wrong with a document's block ids: every paragraph and heading needs a well-formed
 * id, and no id may repeat. Empty means the ids are valid.
 */
export const findBlockIdProblems = (doc: TipTapNode): string[] => {
  const problems: string[] = [];
  const seen = new Set<string>();

  const walk = (node: TipTapNode): void => {
    if (node.type === "paragraph" || node.type === "heading") {
      const id = node.attrs?.blockId;
      if (typeof id !== "string" || !BLOCK_ID_PATTERN.test(id)) {
        problems.push(`A ${node.type} has a missing or malformed block id (${String(id)}).`);
      } else if (seen.has(id)) {
        problems.push(`Block id ${id} is used more than once.`);
      } else {
        seen.add(id);
      }
    }
    node.content?.forEach(walk);
  };

  walk(doc);
  return problems;
};

/**
 * What the blocks look like once a suggestion is accepted, matching the editor's Accept: a
 * rewrite keeps the block's id and type, an addition is a new paragraph after the anchor with
 * the next id above any in the list. Expects a suggestion that passed `checkSuggestion`. Returns the id of the
 * block that now holds the suggested text.
 */
export const applySuggestionToBlocks = (
  blocks: readonly Block[],
  suggestion: ModelSuggestion,
): { blocks: Block[]; changedBlockId: string } => {
  const index = blocks.findIndex((b) => b.id === suggestion.anchorBlockId);
  if (index === -1) throw new Error(`No block ${suggestion.anchorBlockId} to apply to.`);
  if (suggestion.kind === "replace") {
    return {
      blocks: blocks.map((b, i) => (i === index ? { ...b, text: suggestion.text } : b)),
      changedBlockId: suggestion.anchorBlockId,
    };
  }
  const highest = Math.max(0, ...blocks.map((b) => Number(b.id.slice(2))));
  const added: Block = {
    id: `b-${String(highest + 1).padStart(3, "0")}`,
    // The editor inserts the paragraph right after the anchor, so after a list item's paragraph
    // it lands inside that list item.
    type: blocks[index]?.type === "listItem" ? "listItem" : "paragraph",
    text: suggestion.text,
  };
  return {
    blocks: [...blocks.slice(0, index + 1), added, ...blocks.slice(index + 1)],
    changedBlockId: added.id,
  };
};
