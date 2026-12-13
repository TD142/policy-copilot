import { describe, expect, it } from "vitest";
import { applySuggestionToBlocks, deriveBlocks, findBlockIdProblems } from "./blocks.ts";
import type { Block, TipTapNode } from "./schemas.ts";

const para = (blockId: string, ...content: TipTapNode[]): TipTapNode => ({
  type: "paragraph",
  attrs: { blockId },
  content,
});
const text = (value: string): TipTapNode => ({ type: "text", text: value });

describe("deriveBlocks", () => {
  it("indexes headings, paragraphs and list items in document order", () => {
    const doc: TipTapNode = {
      type: "doc",
      content: [
        { type: "heading", attrs: { blockId: "b-001", level: 2 }, content: [text("Scope")] },
        para("b-002", text("Applies to "), {
          type: "text",
          text: "everyone",
          marks: [{ type: "bold" }],
        }),
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [para("b-003", text("Staff"))] }],
        },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [{ type: "tableCell", content: [para("b-004", text("Cell"))] }],
            },
          ],
        },
      ],
    };

    expect(deriveBlocks(doc)).toEqual([
      { id: "b-001", type: "heading", level: 2, text: "Scope" },
      { id: "b-002", type: "paragraph", text: "Applies to everyone" },
      { id: "b-003", type: "listItem", text: "Staff" },
      { id: "b-004", type: "paragraph", text: "Cell" },
    ]);
  });

  it("skips empty blocks and blocks without ids, and keeps hard breaks as newlines", () => {
    const doc: TipTapNode = {
      type: "doc",
      content: [
        para("b-001"),
        { type: "paragraph", content: [text("no id")] },
        para("b-002", text("one"), { type: "hardBreak" }, text("two")),
      ],
    };

    expect(deriveBlocks(doc)).toEqual([{ id: "b-002", type: "paragraph", text: "one\ntwo" }]);
  });
});

describe("findBlockIdProblems", () => {
  it("accepts unique, well-formed ids", () => {
    const doc: TipTapNode = { type: "doc", content: [para("b-001"), para("b-002")] };
    expect(findBlockIdProblems(doc)).toEqual([]);
  });

  it("reports missing, malformed and repeated ids", () => {
    const doc: TipTapNode = {
      type: "doc",
      content: [
        para("b-001"),
        { type: "paragraph" },
        { type: "heading", attrs: { blockId: "x-9", level: 1 } },
        para("b-001"),
      ],
    };
    expect(findBlockIdProblems(doc)).toEqual([
      "A paragraph has a missing or malformed block id (undefined).",
      "A heading has a missing or malformed block id (x-9).",
      "Block id b-001 is used more than once.",
    ]);
  });
});

describe("applySuggestionToBlocks", () => {
  const blocks: Block[] = [
    { id: "b-001", type: "heading", level: 1, text: "Access" },
    { id: "b-002", type: "paragraph", text: "Old wording." },
    { id: "b-004", type: "listItem", text: "A list item." },
  ];
  const suggestion = (kind: "insert" | "replace", anchorBlockId: string) => ({
    kind,
    anchorBlockId,
    text: "New wording.",
    rationale: "Because.",
  });

  it("rewrites a block in place, keeping its id", () => {
    const result = applySuggestionToBlocks(blocks, suggestion("replace", "b-002"));
    expect(result.changedBlockId).toBe("b-002");
    expect(result.blocks[1]).toEqual({ id: "b-002", type: "paragraph", text: "New wording." });
    expect(blocks[1]?.text).toBe("Old wording.");
  });

  it("adds a paragraph after the anchor with an id above every existing one", () => {
    const result = applySuggestionToBlocks(blocks, suggestion("insert", "b-001"));
    expect(result.changedBlockId).toBe("b-005");
    expect(result.blocks.map((b) => b.id)).toEqual(["b-001", "b-005", "b-002", "b-004"]);
    expect(result.blocks[1]).toEqual({ id: "b-005", type: "paragraph", text: "New wording." });
  });

  it("puts an addition after a list item inside that list item, as the editor does", () => {
    const result = applySuggestionToBlocks(blocks, suggestion("insert", "b-004"));
    expect(result.blocks.at(-1)?.type).toBe("listItem");
  });

  it("throws for an anchor that is not there", () => {
    expect(() => applySuggestionToBlocks(blocks, suggestion("insert", "b-009"))).toThrow(/b-009/);
  });
});
