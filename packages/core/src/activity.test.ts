import { describe, expect, it } from "vitest";
import { buildActivity } from "./activity.ts";

const doc = (id: string, createdAt: string, updatedAt = createdAt) => ({
  id,
  title: `Policy ${id}`,
  createdAt,
  updatedAt,
});

describe("buildActivity", () => {
  it("lists imports, later edits and analyses, newest first", () => {
    const items = buildActivity(
      [
        doc("a", "2026-12-01T10:00:00.000Z", "2026-12-03T10:00:00.000Z"),
        doc("b", "2026-12-02T10:00:00.000Z"),
      ],
      [
        {
          documentId: "a",
          createdAt: "2026-12-04T10:00:00.000Z",
          mappings: [
            { controlId: "A.5.1", coverage: "covered", citations: ["b-001"], rationale: "r" },
            { controlId: "A.5.2", coverage: "partial", citations: ["b-001"], rationale: "r" },
          ],
          gaps: [{ controlId: "A.5.3", reason: "r" }],
        },
      ],
      10,
    );
    expect(items.map((i) => [i.kind, i.documentId])).toEqual([
      ["analysed", "a"],
      ["edited", "a"],
      ["imported", "b"],
      ["imported", "a"],
    ]);
    expect(items[0]).toMatchObject({ covered: 1, partial: 1, gaps: 1, title: "Policy a" });
  });

  it("treats an update within a second of import as part of the import", () => {
    const items = buildActivity(
      [doc("a", "2026-12-01T10:00:00.000Z", "2026-12-01T10:00:00.400Z")],
      [],
      10,
    );
    expect(items.map((i) => i.kind)).toEqual(["imported"]);
  });

  it("drops analyses of deleted documents and keeps only the newest items", () => {
    const items = buildActivity(
      [doc("a", "2026-12-01T10:00:00.000Z"), doc("b", "2026-12-02T10:00:00.000Z")],
      [{ documentId: "gone", createdAt: "2026-12-05T10:00:00.000Z", mappings: [], gaps: [] }],
      1,
    );
    expect(items).toEqual([expect.objectContaining({ kind: "imported", documentId: "b" })]);
  });
});
