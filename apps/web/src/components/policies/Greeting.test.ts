import type { Coverage } from "@policy-copilot/core";
import { describe, expect, it } from "vitest";
import { statusLine } from "./Greeting.tsx";

const coverage = (gapIn: string[][], pending = 0): Coverage => ({
  policies: Array.from({ length: pending }, (_, i) => ({
    id: `p${i}`,
    title: "P",
    analysis: "stale" as const,
    analysedAt: "2026-12-01T09:00:00.000Z",
  })),
  controls: gapIn.map((ids, i) => ({
    controlId: `A.5.${i + 1}`,
    status: ids.length ? ("gap" as const) : ("covered" as const),
    coveredBy: ids.length ? [] : [{ documentId: "a", coverage: "covered" as const }],
    gapIn: ids,
  })),
  totals: {
    covered: gapIn.filter((ids) => !ids.length).length,
    partial: 0,
    gap: gapIn.filter((ids) => ids.length).length,
    unaddressed: 0,
  },
});

describe("statusLine", () => {
  it("counts only the policies the uncovered controls are missing from", () => {
    const result = coverage([[], ["a"]]);
    // A gap in policy b for a control policy a already covers is not an uncovered control.
    result.controls[0]?.gapIn.push("b");
    expect(statusLine(result)).toBe(
      "1 of 2 Annex A controls are covered. 1 gap across 1 policy needs attention.",
    );
  });

  it("counts gaps and the policies they are in", () => {
    expect(statusLine(coverage([[], ["a", "b"], ["a"]]))).toBe(
      "1 of 3 Annex A controls are covered. 2 gaps across 2 policies need attention.",
    );
  });

  it("mentions policies waiting for analysis", () => {
    expect(statusLine(coverage([[], ["a"]], 2))).toBe(
      "1 of 2 Annex A controls are covered. 1 gap across 1 policy needs attention, and 2 policies need analysing.",
    );
  });

  it("says when nothing needs doing", () => {
    expect(statusLine(coverage([[], []]))).toBe(
      "2 of 2 Annex A controls are covered. Nothing needs attention.",
    );
  });
});
