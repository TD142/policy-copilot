import type { GroundedAnalysis } from "@policy-copilot/core";

/**
 * One closed-loop check: ask for wording for a control the analysis called a gap or a partial
 * mapping, accept it, re-run the analysis and see whether the control is now covered.
 */
export type ClosureAttempt = {
  sample: string;
  controlId: string;
  startedAs: "gap" | "partial";
  /**
   * - closed: mapped as covered, citing the suggested text
   * - improved: a gap that is now partly covered, citing the suggested text
   * - uncited: mapped, but not because of the suggested text
   * - unchanged: still a gap or still partial
   * - rejected: the suggestion failed `checkSuggestion`, so it was never applied
   */
  outcome: "closed" | "improved" | "uncited" | "unchanged" | "rejected";
  /** Controls mapped before the change that the re-analysis no longer maps. */
  lost: string[];
};

/** Gaps first, then partial mappings, in the order the analysis gave them. */
export const closureTargets = (analysis: GroundedAnalysis, limit: number) =>
  [
    ...analysis.gaps.map((g) => ({ controlId: g.controlId, startedAs: "gap" as const })),
    ...analysis.mappings
      .filter((m) => m.coverage === "partial")
      .map((m) => ({ controlId: m.controlId, startedAs: "partial" as const })),
  ].slice(0, limit);

export const scoreClosure = (
  target: { controlId: string; startedAs: "gap" | "partial" },
  before: GroundedAnalysis,
  after: GroundedAnalysis,
  changedBlockId: string,
): Pick<ClosureAttempt, "outcome" | "lost"> => {
  const afterIds = new Set(after.mappings.map((m) => m.controlId));
  const lost = before.mappings.map((m) => m.controlId).filter((id) => !afterIds.has(id));
  const mapping = after.mappings.find((m) => m.controlId === target.controlId);

  if (!mapping) return { outcome: "unchanged", lost };
  if (!mapping.citations.includes(changedBlockId)) return { outcome: "uncited", lost };
  if (mapping.coverage === "covered") return { outcome: "closed", lost };
  return { outcome: target.startedAs === "gap" ? "improved" : "unchanged", lost };
};
