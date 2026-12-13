import type { Control, Mapping } from "@policy-copilot/core";
import { describe, expect, it } from "vitest";
import { groupByTheme } from "./analysis.ts";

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
