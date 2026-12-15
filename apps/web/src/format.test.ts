import { describe, expect, it } from "vitest";
import { formatRelative } from "./format.ts";

describe("formatRelative", () => {
  const now = Date.parse("2026-12-15T12:00:00.000Z");

  it("picks the largest unit that fits", () => {
    expect(formatRelative("2026-12-15T11:59:30.000Z", now)).toBe("just now");
    expect(formatRelative("2026-12-15T11:15:00.000Z", now)).toBe("45 minutes ago");
    expect(formatRelative("2026-12-14T12:00:00.000Z", now)).toBe("yesterday");
    expect(formatRelative("2026-12-12T12:00:00.000Z", now)).toBe("3 days ago");
  });
});
