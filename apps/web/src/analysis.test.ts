import type { Control, Coverage, CoverageStatus, Mapping } from "@policy-copilot/core";
import { describe, expect, it } from "vitest";
import {
  countsByPolicy,
  coverageByTheme,
  groupByTheme,
  mappedByPolicyAndTheme,
  totalsByTheme,
} from "./analysis.ts";

const controls: Control[] = [
  { id: "A.5.1", theme: "Organizational", title: "Policies for information security" },
  { id: "A.5.15", theme: "Organizational", title: "Access control" },
  { id: "A.6.3", theme: "People", title: "Awareness" },
  { id: "A.8.5", theme: "Technological", title: "Secure authentication" },
];
const mapping = (controlId: string): Mapping => ({
  controlId,
  coverage: "covered",
  rationale: "r",
  citations: ["b-001"],
});

describe("groupByTheme", () => {
  it("groups by theme in Annex A order and attaches the control", () => {
    const groups = groupByTheme(
      [mapping("A.8.5"), mapping("A.5.15"), mapping("A.6.3"), mapping("A.5.1")],
      controls,
    );
    expect(groups.map((g) => [g.theme, g.items.map((i) => i.controlId)])).toEqual([
      ["Organizational", ["A.5.1", "A.5.15"]],
      ["People", ["A.6.3"]],
      ["Technological", ["A.8.5"]],
    ]);
    expect(groups[0]?.items[1]?.control.title).toBe("Access control");
  });

  it("leaves out unknown controls", () => {
    expect(groupByTheme([mapping("A.9.9")], controls)).toEqual([]);
  });
});

describe("coverageByTheme", () => {
  const row = (controlId: string, status: CoverageStatus) => ({
    controlId,
    status,
    coveredBy: [],
    gapIn: [],
  });
  const coverage: Coverage = {
    policies: [],
    controls: controls.map((c, i) => row(c.id, i % 2 ? "gap" : "covered")),
    totals: { covered: 0, partial: 0, gap: 0, unaddressed: 0 },
  };

  it("groups every row by theme in framework order", () => {
    const groups = coverageByTheme(coverage, controls, null);
    expect(groups.flatMap((g) => g.rows.map((r) => r.controlId))).toEqual(
      controls.map((c) => c.id),
    );
    expect(groups.every((g) => g.rows.every((r) => r.control.theme === g.theme))).toBe(true);
  });

  it("keeps only rows with the chosen status, dropping empty themes", () => {
    const groups = coverageByTheme(coverage, controls, "gap");
    expect(groups.map((g) => [g.theme, g.rows.map((r) => r.controlId)])).toEqual([
      ["Organizational", ["A.5.15"]],
      ["Technological", ["A.8.5"]],
    ]);
  });
});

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
