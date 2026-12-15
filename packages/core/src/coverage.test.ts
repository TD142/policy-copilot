import { describe, expect, it } from "vitest";
import { buildCoverage, type PolicyAnalysis } from "./coverage.ts";
import { controls } from "./framework/index.ts";
import type { Mapping } from "./schemas.ts";

const mapping = (controlId: string, coverage: Mapping["coverage"]): Mapping => ({
  controlId,
  coverage,
  rationale: "Because.",
  citations: ["b-001"],
});
const gap = (controlId: string) => ({ controlId, reason: "Missing." });

const access: PolicyAnalysis = {
  id: "p1",
  title: "Access",
  analysis: {
    mappings: [mapping("A.5.15", "covered"), mapping("A.5.18", "partial")],
    gaps: [gap("A.8.5")],
    current: true,
    createdAt: "2026-12-10T09:00:00.000Z",
  },
};
const suppliers: PolicyAnalysis = {
  id: "p2",
  title: "Suppliers",
  analysis: {
    mappings: [mapping("A.5.18", "covered"), mapping("A.5.19", "partial")],
    gaps: [gap("A.8.5"), gap("A.5.15")],
    current: false,
    createdAt: "2026-12-08T09:00:00.000Z",
  },
};
const draft: PolicyAnalysis = { id: "p3", title: "Draft", analysis: null };

const row = (coverage: ReturnType<typeof buildCoverage>, controlId: string) =>
  coverage.controls.find((c) => c.controlId === controlId);

describe("buildCoverage", () => {
  const coverage = buildCoverage([access, suppliers, draft]);

  it("lists every Annex A control in order", () => {
    expect(coverage.controls.map((c) => c.controlId)).toEqual(controls.map((c) => c.id));
  });

  it("takes the best coverage across policies", () => {
    expect(row(coverage, "A.5.18")).toEqual({
      controlId: "A.5.18",
      status: "covered",
      coveredBy: [
        { documentId: "p1", coverage: "partial" },
        { documentId: "p2", coverage: "covered" },
      ],
      gapIn: [],
    });
    expect(row(coverage, "A.5.19")?.status).toBe("partial");
  });

  it("lets a mapping in one policy outrank a gap in another", () => {
    expect(row(coverage, "A.5.15")).toMatchObject({ status: "covered", gapIn: ["p2"] });
  });

  it("marks gaps, and controls no analysis mentions", () => {
    expect(row(coverage, "A.8.5")).toMatchObject({ status: "gap", gapIn: ["p1", "p2"] });
    expect(row(coverage, "A.7.1")?.status).toBe("unaddressed");
  });

  it("totals the statuses and says which analyses are current", () => {
    expect(coverage.totals).toEqual({
      covered: 2,
      partial: 1,
      gap: 1,
      unaddressed: controls.length - 4,
    });
    expect(coverage.policies.map((p) => p.analysis)).toEqual(["current", "stale", "none"]);
    expect(coverage.policies.map((p) => p.analysedAt)).toEqual([
      "2026-12-10T09:00:00.000Z",
      "2026-12-08T09:00:00.000Z",
      null,
    ]);
  });
});
