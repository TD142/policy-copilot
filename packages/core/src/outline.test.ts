import { describe, expect, it } from "vitest";
import { searchBlocks, sectionsOf } from "./outline.ts";
import type { Block } from "./schemas.ts";

const blocks: Block[] = [
  { id: "b-001", type: "heading", level: 1, text: "Access Control Policy" },
  { id: "b-002", type: "paragraph", text: "Intro." },
  { id: "b-003", type: "heading", level: 2, text: "Joiners" },
  { id: "b-004", type: "listItem", text: "Request access via the service desk." },
  { id: "b-005", type: "paragraph", text: "HR confirms checks." },
  { id: "b-006", type: "heading", level: 2, text: "Leavers" },
  { id: "b-007", type: "paragraph", text: "ACCESS is removed on the last day." },
];

describe("sectionsOf", () => {
  it("lists headings with the blocks under them, subsections included", () => {
    expect(sectionsOf(blocks)).toEqual([
      { blockId: "b-001", level: 1, title: "Access Control Policy", blockCount: 4 },
      { blockId: "b-003", level: 2, title: "Joiners", blockCount: 2 },
      { blockId: "b-006", level: 2, title: "Leavers", blockCount: 1 },
    ]);
  });
});

describe("searchBlocks", () => {
  it("matches text ignoring case", () => {
    expect(searchBlocks(blocks, "access").map((b) => b.id)).toEqual(["b-001", "b-004", "b-007"]);
  });

  it("returns nothing for an empty query", () => {
    expect(searchBlocks(blocks, "  ")).toEqual([]);
  });
});
