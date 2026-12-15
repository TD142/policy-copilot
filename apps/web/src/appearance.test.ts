// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAppearance, initialAppearance, saveAppearance } from "./appearance.ts";

const systemPrefersDark = (dark: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: dark && query.includes("dark") }));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("appearance", () => {
  it("follows the system until the user picks one", () => {
    systemPrefersDark(true);
    expect(initialAppearance()).toBe("dark");
    systemPrefersDark(false);
    expect(initialAppearance()).toBe("light");
  });

  it("applying the system's choice at startup does not save it", () => {
    systemPrefersDark(false);
    applyAppearance(initialAppearance());
    systemPrefersDark(true);
    expect(initialAppearance()).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("a saved choice wins over the system", () => {
    systemPrefersDark(true);
    saveAppearance("light");
    expect(initialAppearance()).toBe("light");
  });
});
