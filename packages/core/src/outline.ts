import type { Block } from "./schemas.ts";

export type Section = { blockId: string; level: number; title: string; blockCount: number };

/**
 * The document's headings in order. `blockCount` is how many non-heading blocks sit under the
 * heading, including its subsections, up to the next heading at the same or a higher level.
 */
export const sectionsOf = (blocks: readonly Block[]): Section[] =>
  blocks.flatMap((block, index) => {
    if (block.type !== "heading") return [];
    const level = block.level ?? 1;
    let blockCount = 0;
    for (const next of blocks.slice(index + 1)) {
      if (next.type === "heading" && (next.level ?? 1) <= level) break;
      if (next.type !== "heading") blockCount++;
    }
    return [{ blockId: block.id, level, title: block.text, blockCount }];
  });

/** Blocks whose text contains the query, ignoring case. */
export const searchBlocks = (blocks: readonly Block[], query: string): Block[] => {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [];
  return blocks.filter((b) => b.text.toLocaleLowerCase().includes(needle));
};
