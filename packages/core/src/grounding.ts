import type { Block, ModelAnalysis } from "./schemas.ts";

export type GroundedAnalysis = ModelAnalysis & { dropped: number };

/**
 * Keeps only suggestions whose ids exist: control ids in the framework, citations in the
 * document. Returns the survivors and how many suggestions were removed.
 */
export const ground = (analysis: ModelAnalysis, blocks: readonly Block[]): GroundedAnalysis => {
  // TODO(Tom): drop rules (SPEC §7) — unknown control id, any unknown citation, or no
  // citations drops the mapping; unknown control id drops the gap; count every drop.
  void analysis;
  void blocks;
  throw new Error("ground() not implemented");
};
