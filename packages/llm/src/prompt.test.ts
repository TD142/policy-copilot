import { controls, type Block } from "@policy-copilot/core";
import { describe, expect, it } from "vitest";
import { analysisCacheKey } from "./analyse.ts";
import { buildSystemPrompt, buildUserMessage } from "./prompt.ts";

const blocks: Block[] = [
  { id: "b-001", type: "heading", level: 1, text: "Access control" },
  { id: "b-002", type: "paragraph", text: "Access is reviewed every quarter." },
];

describe("buildSystemPrompt", () => {
  it("lists every control id exactly once", () => {
    const prompt = buildSystemPrompt(controls);
    for (const c of controls) expect(prompt).toContain(`\n${c.id} | ${c.theme} | ${c.title}`);
    expect(prompt.match(/^A\.\d\.\d+ \|/gm)).toHaveLength(controls.length);
  });
});

describe("buildUserMessage", () => {
  it("puts each block's id and type in front of its text", () => {
    expect(buildUserMessage("Access Control Policy", blocks)).toBe(
      "Policy: Access Control Policy\n\n" +
        "[b-001] (heading) Access control\n" +
        "[b-002] (paragraph) Access is reviewed every quarter.",
    );
  });
});

describe("analysisCacheKey", () => {
  const input = { title: "Access Control Policy", blocks };
  const key = analysisCacheKey(input, "model-a");

  it("is stable for the same text and model", () => {
    expect(analysisCacheKey(structuredClone(input), "model-a")).toBe(key);
  });

  it("changes when the text or the model changes", () => {
    const edited = blocks.map((b) =>
      b.id === "b-002" ? { ...b, text: "Access is reviewed every month." } : b,
    );
    expect(analysisCacheKey({ ...input, blocks: edited }, "model-a")).not.toBe(key);
    expect(analysisCacheKey(input, "model-b")).not.toBe(key);
  });
});
