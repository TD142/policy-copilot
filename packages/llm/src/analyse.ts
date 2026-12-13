import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { AnthropicError, APIError } from "@anthropic-ai/sdk";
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

/**
 * Runs one model call and returns its parsed output. Every way it can fail becomes an
 * AnalysisFailedError (the original error is kept as `cause` for the logs):
 * - the service rejected the call (access denied, throttled, overloaded): APIError;
 * - the output was cut off, refused or didn't fit the schema: the SDK's parser throws an
 *   AnthropicError, or the response says so;
 * - the service couldn't be reached at all, e.g. no AWS credentials.
 */
const callModel = async <R extends { stop_reason: string | null; parsed_output: unknown }>(
  what: string,
  call: () => Promise<R>,
): Promise<R & { parsed_output: NonNullable<R["parsed_output"]> }> => {
  let response;
  try {
    response = await call();
  } catch (error) {
    if (error instanceof APIError) {
      throw new AnalysisFailedError(
        `The model service rejected the request (${error.status ?? "no status"}): ${error.message}`,
        { cause: error },
      );
    }
    if (error instanceof AnthropicError) {
      throw new AnalysisFailedError(
        `The model's ${what} was cut off, refused or not in the expected format.`,
        { cause: error },
      );
    }
    throw new AnalysisFailedError(
      `Could not reach the model service: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (response.stop_reason === "refusal") {
    throw new AnalysisFailedError(`The model declined to write the ${what}.`);
  }
  if (response.stop_reason === "max_tokens") {
    throw new AnalysisFailedError(`The ${what} was cut off before it finished.`);
  }
  if (!response.parsed_output) {
    throw new AnalysisFailedError(`The model's output did not match the ${what} schema.`);
  }
  return response as R & { parsed_output: NonNullable<R["parsed_output"]> };
};

export const createAnalyser = (
  options: { client?: AnthropicBedrock; model?: string; maxRetries?: number } = {},
) => {
  // Created on first use, so the API can start without AWS credentials until someone analyses.
  // Credentials come from the standard AWS chain (AWS_PROFILE, AWS_REGION).
  let client = options.client;
  const model = options.model ?? DEFAULT_MODEL;
  const system = buildSystemPrompt(controls);

  /** Ids in the result are unchecked: run it through `ground()` before trusting it. */
  const analyse = async (input: AnalysisInput) => {
    const bedrock = (client ??= new AnthropicBedrock({ maxRetries: options.maxRetries }));
    const response = await callModel("analysis", () =>
      bedrock.beta.messages.parse({
        model,
        max_tokens: 16000,
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: buildUserMessage(input.title, input.blocks) }],
        output_config: { effort: "high", format: betaZodOutputFormat(ModelAnalysisSchema) },
      }),
    );
    const analysis: ModelAnalysis = response.parsed_output;
    return { analysis, model: response.model, usage: response.usage };
  };

  /** Drafts wording for one control. The anchor is unchecked: run `checkSuggestion` on it. */
  const suggest = async ({ title, blocks, control, current }: SuggestionInput) => {
    const bedrock = (client ??= new AnthropicBedrock({ maxRetries: options.maxRetries }));
    const response = await callModel("suggestion", () =>
      bedrock.beta.messages.parse({
        model,
        max_tokens: 4000,
        system: SUGGESTION_SYSTEM_PROMPT,
        messages: [
          { role: "user", content: buildSuggestionMessage(title, blocks, control, current) },
        ],
        output_config: { effort: "medium", format: betaZodOutputFormat(ModelSuggestionSchema) },
      }),
    );
    const suggestion: ModelSuggestion = response.parsed_output;
    return { suggestion, model: response.model };
  };

  return { model, analyse, suggest };
};

export type Analyser = ReturnType<typeof createAnalyser>;
