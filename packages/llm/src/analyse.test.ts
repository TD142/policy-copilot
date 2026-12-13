import type { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { AnthropicError, APIError } from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { AnalysisFailedError, createAnalyser } from "./analyse.ts";

const input = { title: "Policy", blocks: [{ id: "b-001", type: "paragraph" as const, text: "x" }] };
const ok = { mappings: [], gaps: [] };

/** An analyser whose Bedrock client answers (or fails) the way the test says. */
const analyserWith = (parse: () => Promise<unknown>) =>
  createAnalyser({
    client: { beta: { messages: { parse } } } as unknown as AnthropicBedrock,
    model: "test-model",
  });

const response = (stop_reason: string, parsed_output: unknown) => ({
  stop_reason,
  parsed_output,
  model: "answered-by",
  usage: {},
});

describe("analyse", () => {
  it("returns the parsed analysis and the model that answered", async () => {
    const result = await analyserWith(async () => response("end_turn", ok)).analyse(input);
    expect(result.analysis).toEqual(ok);
    expect(result.model).toBe("answered-by");
  });

  it.each([
    ["a refusal", response("refusal", null), /declined/],
    ["a cut-off answer", response("max_tokens", null), /cut off/],
    ["no parsed output", response("end_turn", null), /schema/],
  ])("turns %s into AnalysisFailedError", async (_, answer, message) => {
    const analyse = analyserWith(async () => answer).analyse(input);
    await expect(analyse).rejects.toThrow(AnalysisFailedError);
    await expect(analyse).rejects.toThrow(message);
  });

  it("turns a parse failure inside the SDK into AnalysisFailedError", async () => {
    const analyse = analyserWith(async () => {
      throw new AnthropicError("Failed to parse structured output");
    }).analyse(input);
    await expect(analyse).rejects.toThrow(/cut off, refused or not in the expected format/);
  });

  it("turns a rejected request (e.g. access denied) into AnalysisFailedError", async () => {
    const analyse = analyserWith(async () => {
      throw new APIError(403, undefined, "model not available", new Headers());
    }).analyse(input);
    await expect(analyse).rejects.toThrow(/rejected the request \(403\)/);
  });

  it("turns an unreachable service (e.g. no credentials) into AnalysisFailedError", async () => {
    const error = new Error("Could not load credentials");
    const analyse = analyserWith(async () => {
      throw error;
    }).analyse(input);
    await expect(analyse).rejects.toMatchObject({ cause: error });
    await expect(analyse).rejects.toThrow(/Could not reach the model service/);
  });

  it("handles suggestions the same way", async () => {
    const suggest = analyserWith(async () => response("max_tokens", null)).suggest({
      ...input,
      control: { id: "A.5.1", theme: "Organizational", title: "Policies" },
    });
    await expect(suggest).rejects.toThrow(/suggestion was cut off/);
  });
});
