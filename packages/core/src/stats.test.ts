import { describe, expect, it } from "vitest";
import type { Coverage } from "./coverage.ts";
import type { Control } from "./schemas.ts";
import { countsByPolicy, mappedByPolicyAndTheme, totalsByTheme } from "./stats.ts";

const controls: Control[] = [
  { id: "A.5.1", theme: "Organizational", title: "Policies for information security" },
  { id: "A.5.15", theme: "Organizational", title: "Access control" },
  { id: "A.6.3", theme: "People", title: "Awareness" },
  { id: "A.8.5", theme: "Technological", title: "Secure authentication" },
];

describe("countsByPolicy", () => {
  it("counts covered, partial and gap controls per policy", () => {
    const coverage: Coverage = {
      policies: [],
      controls: [
        {
          controlId: "A.5.1",
          status: "covered",
          coveredBy: [
            { documentId: "a", coverage: "covered" },
            { documentId: "b", coverage: "partial" },
          ],
          gapIn: [],
        },
        { controlId: "A.5.2", status: "gap", coveredBy: [], gapIn: ["a", "b"] },
        {
          controlId: "A.5.3",
          status: "covered",
          coveredBy: [{ documentId: "a", coverage: "covered" }],
          gapIn: [],
        },
      ],
      totals: { covered: 2, partial: 0, gap: 1, unaddressed: 0 },
    };
    expect(Object.fromEntries(countsByPolicy(coverage))).toEqual({
      a: { covered: 2, partial: 0, gaps: 1 },
      b: { covered: 0, partial: 1, gaps: 1 },
    });
  });
});

describe("totalsByTheme and mappedByPolicyAndTheme", () => {
  const coverage: Coverage = {
    policies: [],
    controls: controls.map((c, i) => ({
      controlId: c.id,
      status: i % 2 ? "gap" : "covered",
      coveredBy: i % 2 ? [] : [{ documentId: "a", coverage: "covered" as const }],
      gapIn: i % 2 ? ["a"] : [],
    })),
    totals: { covered: 0, partial: 0, gap: 0, unaddressed: 0 },
  };

  it("totals statuses per theme in Annex A order, including empty themes", () => {
    const totals = totalsByTheme(coverage, controls);
    expect(totals.map((t) => t.theme)).toEqual([
      "Organizational",
      "People",
      "Physical",
      "Technological",
    ]);
    const sum = totals.reduce((n, t) => n + t.controls, 0);
    expect(sum).toBe(controls.length);
    for (const t of totals) {
      const mine = controls.filter((c) => c.theme === t.theme);
      expect(t.controls).toBe(mine.length);
    }
  });

  it("counts each policy's mapped controls per theme", () => {
    const counts = mappedByPolicyAndTheme(coverage, controls).get("a");
    const expected = { Organizational: 0, People: 0, Physical: 0, Technological: 0 };
    controls.forEach((c, i) => {
      if (i % 2 === 0) expected[c.theme] += 1;
    });
    expect(counts).toEqual(expected);
  });
});
