import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  controls,
  ModelAnalysisSchema,
  ModelSuggestionSchema,
  type Block,
  type Control,
  type Mapping,
  type ModelAnalysis,
  type ModelSuggestion,
} from "@policy-copilot/core";
import { createHash } from "node:crypto";
import {
  buildSuggestionMessage,
  buildSystemPrompt,
  buildUserMessage,
  PROMPT_VERSION,
  SUGGESTION_SYSTEM_PROMPT,
} from "./prompt.ts";

/** Claude Sonnet through the EU cross-region inference profile on Amazon Bedrock. */
export const DEFAULT_MODEL = "eu.anthropic.claude-sonnet-4-6";

/** The model could not produce a usable analysis (refusal, truncation, unparseable output). */
export class AnalysisFailedError extends Error {}

export type AnalysisInput = { title: string; blocks: readonly Block[] };

export type SuggestionInput = AnalysisInput & {
  control: Control;
  /** The existing mapping when the control is only partly covered. */
  current?: Mapping;
};

/**
 * Identifies an analysis result: same text, model and prompt give the same key, so a stored
 * analysis can be reused. Formatting-only edits do not change the blocks, so they hit the cache.
 */
export const analysisCacheKey = ({ title, blocks }: AnalysisInput, model: string) =>
  createHash("sha256")
    .update(JSON.stringify({ promptVersion: PROMPT_VERSION, model, title, blocks }))
    .digest("hex");

/** The parsed output, or AnalysisFailedError if the model refused, ran out of room or misformatted. */
const usableOutput = <T>(
  response: { stop_reason: string | null; parsed_output: T | null },
  what: string,
): T => {
  if (response.stop_reason === "refusal")
    throw new AnalysisFailedError(`The model declined to write the ${what}.`);
  if (response.stop_reason === "max_tokens") {
    throw new AnalysisFailedError(`The ${what} was cut off before it finished.`);
  }
  if (!response.parsed_output) {
    throw new AnalysisFailedError(`The model's output did not match the ${what} schema.`);
  }
  return response.parsed_output;
};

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

    const analysis: ModelAnalysis = usableOutput(response, "analysis");
    return { analysis, model: response.model, usage: response.usage };
  };

  /** Drafts wording for one control. The anchor is unchecked: run `checkSuggestion` on it. */
  const suggest = async ({ title, blocks, control, current }: SuggestionInput) => {
    client ??= new AnthropicBedrock();
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 4000,
      system: SUGGESTION_SYSTEM_PROMPT,
      messages: [
        { role: "user", content: buildSuggestionMessage(title, blocks, control, current) },
      ],
      output_config: { effort: "medium", format: betaZodOutputFormat(ModelSuggestionSchema) },
    });
    const suggestion: ModelSuggestion = usableOutput(response, "suggestion");
    return { suggestion, model: response.model };
  };

  return { model, analyse, suggest };
};

export type Analyser = ReturnType<typeof createAnalyser>;
