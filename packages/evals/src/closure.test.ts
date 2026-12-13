import type { GroundedAnalysis, Mapping } from "@policy-copilot/core";
import { describe, expect, it } from "vitest";
import { closureTargets, scoreClosure } from "./closure.ts";

const mapping = (controlId: string, coverage: Mapping["coverage"], citations: string[]) => ({
  controlId,
  coverage,
  rationale: "Because.",
  citations,
});
const analysis = (mappings: Mapping[], gaps: string[] = []): GroundedAnalysis => ({
  mappings,
  gaps: gaps.map((controlId) => ({ controlId, reason: "Missing." })),
  dropped: 0,
});

describe("closureTargets", () => {
  it("takes gaps first, then partial mappings, up to the limit", () => {
    const before = analysis(
      [mapping("A.5.15", "covered", ["b-001"]), mapping("A.5.18", "partial", ["b-002"])],
      ["A.8.24", "A.5.23"],
    );
    expect(closureTargets(before, 3)).toEqual([
      { controlId: "A.8.24", startedAs: "gap" },
      { controlId: "A.5.23", startedAs: "gap" },
      { controlId: "A.5.18", startedAs: "partial" },
    ]);
    expect(closureTargets(before, 1)).toHaveLength(1);
  });
});

describe("scoreClosure", () => {
  const gap = { controlId: "A.8.24", startedAs: "gap" as const };
  const partial = { controlId: "A.5.18", startedAs: "partial" as const };
  const before = analysis([mapping("A.5.15", "covered", ["b-001"])], ["A.8.24"]);

  it("is closed when the control is covered and cites the new text", () => {
    const after = analysis([
      mapping("A.5.15", "covered", ["b-001"]),
      mapping("A.8.24", "covered", ["b-009"]),
    ]);
    expect(scoreClosure(gap, before, after, "b-009")).toEqual({ outcome: "closed", lost: [] });
  });

  it("counts a gap that became partial as improved, a partial that stayed partial as unchanged", () => {
    const after = analysis([
      mapping("A.5.15", "covered", ["b-001"]),
      mapping("A.8.24", "partial", ["b-009"]),
      mapping("A.5.18", "partial", ["b-009"]),
    ]);
    expect(scoreClosure(gap, before, after, "b-009").outcome).toBe("improved");
    expect(scoreClosure(partial, before, after, "b-009").outcome).toBe("unchanged");
  });

  it("does not credit a mapping that ignores the new text", () => {
    const after = analysis([mapping("A.8.24", "covered", ["b-001"])]);
    expect(scoreClosure(gap, before, after, "b-009").outcome).toBe("uncited");
  });

  it("reports controls the change lost", () => {
    const after = analysis([], ["A.8.24"]);
    expect(scoreClosure(gap, before, after, "b-009")).toEqual({
      outcome: "unchanged",
      lost: ["A.5.15"],
    });
  });
});
