import type { Block, Mapping, ModelAnalysis } from "@policy-copilot/core";
import { describe, expect, it } from "vitest";
import type { EvalCase } from "./cases.ts";
import { scoreAnalysis } from "./score.ts";

const blocks: Block[] = ["b-001", "b-002", "b-003"].map((id) => ({
  id,
  type: "paragraph",
  text: id,
}));
const labels: EvalCase = {
  sample: "test",
  expected: [
    { controlId: "A.5.15", mustCiteAnyOf: ["b-002"] },
    { controlId: "A.5.17", mustCiteAnyOf: ["b-003"] },
  ],
  acceptable: ["A.5.1"],
  mustNotMap: ["A.8.13"],
  citedText: { "b-002": "b-002", "b-003": "b-003" },
};
const mapping = (controlId: string, citations: string[]): Mapping => ({
  controlId,
  coverage: "covered",
  rationale: "r",
  citations,
});

describe("scoreAnalysis", () => {
  it("scores a perfect answer as 1 everywhere", () => {
    const raw: ModelAnalysis = {
      mappings: [mapping("A.5.15", ["b-002"]), mapping("A.5.17", ["b-003"])],
      gaps: [],
    };
    expect(scoreAnalysis(raw, blocks, labels)).toMatchObject({
      recall: 1,
      precision: 1,
      citationHitRate: 1,
      citationValidityBefore: 1,
      citationValidityAfter: 1,
      controlValidityBefore: 1,
      dropped: 0,
    });
  });

  it("counts misses, unlabelled and forbidden mappings, and invented ids", () => {
    const raw: ModelAnalysis = {
      mappings: [
        mapping("A.5.15", ["b-001"]), // expected, wrong citation
        mapping("A.5.1", ["b-001"]), // acceptable
        mapping("A.8.13", ["b-001"]), // must not map
        mapping("A.8.20", ["b-001"]), // unlabelled
        mapping("A.5.99", ["b-001"]), // invented control: dropped
        mapping("A.5.16", ["b-009"]), // invented citation: dropped
      ],
      gaps: [{ controlId: "A.5.17", reason: "r" }],
    };
    const score = scoreAnalysis(raw, blocks, labels);

    expect(score.recall).toBe(0.5);
    expect(score.precision).toBe(2 / 4);
    expect(score.citationHitRate).toBe(0);
    expect(score.citationValidityBefore).toBe(5 / 6);
    expect(score.citationValidityAfter).toBe(1);
    expect(score.controlValidityBefore).toBe(6 / 7);
    expect(score.dropped).toBe(2);
    expect(score.missed).toEqual(["A.5.17"]);
    expect(score.unlabelled).toEqual(["A.8.13", "A.8.20"]);
    expect(score.mustNotMapHits).toEqual(["A.8.13"]);
    expect(score.contradictoryGaps).toEqual(["A.5.17"]);
  });

  it("treats an empty answer as no recall but nothing wrong", () => {
    const score = scoreAnalysis({ mappings: [], gaps: [] }, blocks, labels);
    expect(score.recall).toBe(0);
    expect(score.precision).toBe(1);
  });
});
