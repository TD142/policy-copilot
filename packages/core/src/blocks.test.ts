import { describe, expect, it } from "vitest";
import { deriveBlocks, findBlockIdProblems } from "./blocks.ts";
import type { TipTapNode } from "./schemas.ts";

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
