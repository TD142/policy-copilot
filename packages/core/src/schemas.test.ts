import { describe, expect, it } from "vitest";
import { BlockIdSchema, BlockSchema } from "./schemas.ts";

describe("block ids", () => {
  it("accepts zero-padded b- ids", () => {
    expect(BlockIdSchema.safeParse("b-001").success).toBe(true);
    expect(BlockIdSchema.safeParse("b-1234").success).toBe(true);
  });

  it("rejects anything else", () => {
    for (const id of ["b-1", "p-001", "B-001", "b-001 ", ""]) {
      expect(BlockIdSchema.safeParse(id).success).toBe(false);
    }
  });

  it("validates a block", () => {
    const block = { id: "b-002", type: "heading", level: 1, text: "Purpose" };
    expect(BlockSchema.parse(block)).toEqual(block);
  });
});
