import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  controls,
  ModelAnalysisSchema,
  type Block,
  type ModelAnalysis,
} from "@policy-copilot/core";
import { createHash } from "node:crypto";
import { buildSystemPrompt, buildUserMessage, PROMPT_VERSION } from "./prompt.ts";

/** Claude Sonnet through the EU cross-region inference profile on Amazon Bedrock. */
export const DEFAULT_MODEL = "eu.anthropic.claude-sonnet-4-6";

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

export const createAnalyser = (options: { client?: AnthropicBedrock; model?: string } = {}) => {
  // Created on first use, so the API can start without AWS credentials until someone analyses.
  // Credentials come from the standard AWS chain (AWS_PROFILE, AWS_REGION).
  let client = options.client;
  const model = options.model ?? DEFAULT_MODEL;
  const system = buildSystemPrompt(controls);

  /** Ids in the result are unchecked: run it through `ground()` before trusting it. */
  const analyse = async (input: AnalysisInput) => {
    client ??= new AnthropicBedrock();
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 16000,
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
    const analysis: ModelAnalysis = response.parsed_output;
    return { analysis, model: response.model, usage: response.usage };
  };

  return { model, analyse };
};

export type Analyser = ReturnType<typeof createAnalyser>;
