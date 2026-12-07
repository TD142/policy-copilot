import type { Block, TipTapNode } from "./schemas.ts";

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
