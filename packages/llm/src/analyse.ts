import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  controls,
  ModelAnalysisSchema,
  type Block,
  type ModelAnalysis,
} from "@policy-copilot/core";
import { createHash } from "node:crypto";
import { buildSystemPrompt, buildUserMessage, PROMPT_VERSION } from "./prompt.ts";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

/** The model could not produce a usable analysis (refusal, truncation, unparseable output). */
export class AnalysisFailedError extends Error {}

export type AnalysisInput = { title: string; blocks: readonly Block[] };

/**
 * Identifies an analysis result: same text, model and prompt give the same key, so a stored
 * analysis can be reused. Formatting-only edits do not change the blocks, so they hit the cache.
 */
export const analysisCacheKey = ({ title, blocks }: AnalysisInput, model: string) =>
  createHash("sha256")
    .update(JSON.stringify({ promptVersion: PROMPT_VERSION, model, title, blocks }))
    .digest("hex");

export const createAnalyser = (options: { client?: Anthropic; model?: string } = {}) => {
  // Created on first use, so the API can start without credentials until someone analyses.
  let client = options.client;
  const model = options.model ?? DEFAULT_MODEL;
  const system = buildSystemPrompt(controls);

  /** Ids in the result are unchecked: run it through `ground()` before trusting it. */
  const analyse = async (input: AnalysisInput) => {
    client ??= new Anthropic();
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 16000,
      // On a safety decline, the API retries on a fallback model instead of failing.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: buildUserMessage(input.title, input.blocks) }],
      output_config: { effort: "high", format: betaZodOutputFormat(ModelAnalysisSchema) },
    });

    if (response.stop_reason === "refusal") {
      throw new AnalysisFailedError("The model declined to analyse this document.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new AnalysisFailedError("The analysis was cut off before it finished.");
    }
    if (!response.parsed_output) {
      throw new AnalysisFailedError("The model's output did not match the analysis schema.");
    }
    // response.model is the model that actually answered, which differs after a fallback.
    const analysis: ModelAnalysis = response.parsed_output;
    return { analysis, model: response.model, usage: response.usage };
  };

  return { model, analyse };
};

export type Analyser = ReturnType<typeof createAnalyser>;
