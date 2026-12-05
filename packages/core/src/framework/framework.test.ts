import { describe, expect, it } from "vitest";
import { controls, controlsByTheme, isControlId } from "./index.js";

describe("ISO 27001:2022 Annex A framework", () => {
  it("has 93 controls with unique ids", () => {
    expect(controls).toHaveLength(93);
    expect(new Set(controls.map((c) => c.id)).size).toBe(93);
  });

  it.each([
    ["Organizational", 37, "A.5."],
    ["People", 8, "A.6."],
    ["Physical", 14, "A.7."],
    ["Technological", 34, "A.8."],
  ] as const)("has %i controls in %s, numbered in order", (theme, count, prefix) => {
    const ids = controlsByTheme(theme).map((c) => c.id);
    expect(ids).toEqual(Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`));
  });

  it("recognises only framework ids", () => {
    expect(isControlId("A.5.15")).toBe(true);
    expect(isControlId("A.8.34")).toBe(true);
    expect(isControlId("A.8.35")).toBe(false);
    expect(isControlId("A.5.0")).toBe(false);
    expect(isControlId("a.5.1")).toBe(false);
  });
});
