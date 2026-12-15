import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

export type OutlineEntry = { blockId: string; level: number; text: string };

/** The document's headings in order, like Word's navigation pane. Empty headings are skipped. */
export const outlineOf = (doc: ProseMirrorNode): OutlineEntry[] => {
  const entries: OutlineEntry[] = [];
  doc.descendants((node) => {
    if (node.type.name !== "heading") return true;
    const text = node.textContent.trim();
    const blockId = node.attrs.blockId as string | null;
    if (text && blockId) entries.push({ blockId, level: Number(node.attrs.level) || 1, text });
    // A heading holds only text; nothing inside it can be another heading.
    return false;
  });
  return entries;
};
