import { describe, expect, it } from "vitest";
import { checkSuggestion, ground } from "./grounding.ts";
import type { Block, Gap, Mapping } from "./schemas.ts";

const blocks: Block[] = [
  { id: "b-001", type: "heading", level: 1, text: "Access Control Policy" },
  { id: "b-002", type: "paragraph", text: "Access is granted on least privilege." },
  { id: "b-003", type: "paragraph", text: "Access is reviewed every quarter." },
];

const mapping = (controlId: string, citations: string[]): Mapping => ({
  controlId,
  coverage: "covered",
  rationale: "Because.",
  citations,
});
const gap = (controlId: string): Gap => ({ controlId, reason: "Not addressed." });

describe("ground", () => {
  it("keeps mappings with a real control and real citations", () => {
    const analysis = { mappings: [mapping("A.5.15", ["b-002", "b-003"])], gaps: [gap("A.8.24")] };
    expect(ground(analysis, blocks)).toEqual({ ...analysis, dropped: 0 });
  });

  it("drops a mapping to a control that is not in Annex A", () => {
    const result = ground({ mappings: [mapping("A.5.99", ["b-002"])], gaps: [] }, blocks);
    expect(result).toEqual({ mappings: [], gaps: [], dropped: 1 });
  });

  it("drops a mapping that cites nothing", () => {
    const result = ground({ mappings: [mapping("A.5.15", [])], gaps: [] }, blocks);
    expect(result).toEqual({ mappings: [], gaps: [], dropped: 1 });
  });

  it("drops a mapping if any citation is not in the document", () => {
    const result = ground({ mappings: [mapping("A.5.15", ["b-002", "b-007"])], gaps: [] }, blocks);
    expect(result).toEqual({ mappings: [], gaps: [], dropped: 1 });
  });

  it("drops a gap for a control that is not in Annex A", () => {
    const result = ground({ mappings: [], gaps: [gap("A.9.9"), gap("A.8.24")] }, blocks);
    expect(result).toEqual({ mappings: [], gaps: [gap("A.8.24")], dropped: 1 });
  });

  it("counts every drop across mappings and gaps, keeping order", () => {
    const result = ground(
      {
        mappings: [
          mapping("A.5.15", ["b-002"]),
          mapping("A.5.99", ["b-001"]),
          mapping("A.8.5", ["b-007"]),
          mapping("A.5.18", ["b-003"]),
          mapping("A.5.17", []),
        ],
        gaps: [gap("A.8.24"), gap("A.9.9")],
      },
      blocks,
    );
    expect(result.mappings.map((m) => m.controlId)).toEqual(["A.5.15", "A.5.18"]);
    expect(result.gaps.map((g) => g.controlId)).toEqual(["A.8.24"]);
    expect(result.dropped).toBe(4);
  });

  it("keeps the first mapping of a control and drops repeats", () => {
    const first = mapping("A.5.15", ["b-002"]);
    const result = ground({ mappings: [first, mapping("A.5.15", ["b-003"])], gaps: [] }, blocks);
    expect(result).toEqual({ mappings: [first], gaps: [], dropped: 1 });
  });

  it("drops a gap for a control that is already mapped, and repeated gaps", () => {
    const mapped = mapping("A.5.15", ["b-002"]);
    const result = ground(
      { mappings: [mapped], gaps: [gap("A.5.15"), gap("A.8.24"), gap("A.8.24")] },
      blocks,
    );
    expect(result).toEqual({ mappings: [mapped], gaps: [gap("A.8.24")], dropped: 2 });
  });

  it("merges repeated citations without counting a drop", () => {
    const result = ground(
      { mappings: [mapping("A.5.15", ["b-002", "b-003", "b-002"])], gaps: [] },
      blocks,
    );
    expect(result.mappings[0]?.citations).toEqual(["b-002", "b-003"]);
    expect(result.dropped).toBe(0);
  });

  it("does not let an invalid mapping block a later valid one for the same control", () => {
    const valid = mapping("A.5.15", ["b-002"]);
    const result = ground({ mappings: [mapping("A.5.15", ["b-009"]), valid], gaps: [] }, blocks);
    expect(result).toEqual({ mappings: [valid], gaps: [], dropped: 1 });
  });

  it("does not trust ids by case or whitespace", () => {
    const result = ground({ mappings: [mapping("a.5.15", ["b-002 "])], gaps: [] }, blocks);
    expect(result.dropped).toBe(1);
  });
});

describe("checkSuggestion", () => {
  const suggestion = (kind: "insert" | "replace", anchorBlockId: string, text = "New text.") => ({
    kind,
    anchorBlockId,
    text,
    rationale: "Because.",
  });

  it("accepts an insert after any block and a rewrite of a paragraph", () => {
    expect(checkSuggestion(suggestion("insert", "b-001"), blocks)).toBeNull();
    expect(checkSuggestion(suggestion("replace", "b-002"), blocks)).toBeNull();
  });

  it("rejects an anchor that is not in the document", () => {
    expect(checkSuggestion(suggestion("insert", "b-009"), blocks)).toMatch(/b-009/);
  });

  it("rejects rewriting a heading", () => {
    expect(checkSuggestion(suggestion("replace", "b-001"), blocks)).toMatch(/heading/);
  });

  it("rejects a rewrite that changes nothing", () => {
    const same = suggestion("replace", "b-002", " Access is granted on least privilege. ");
    expect(checkSuggestion(same, blocks)).toMatch(/does not change/);
  });
});
