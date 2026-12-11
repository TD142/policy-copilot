import { describe, expect, it } from "vitest";
import { ground } from "./grounding.ts";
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

  it("does not trust ids by case or whitespace", () => {
    const result = ground({ mappings: [mapping("a.5.15", ["b-002 "])], gaps: [] }, blocks);
    expect(result.dropped).toBe(1);
  });
});
