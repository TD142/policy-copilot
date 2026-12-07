import { BLOCK_ID_PATTERN, type Block, type TipTapNode } from "./schemas.ts";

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
