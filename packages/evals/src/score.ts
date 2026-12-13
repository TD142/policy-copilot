import { ground, isControlId, type Block, type ModelAnalysis } from "@policy-copilot/core";
import type { EvalCase } from "./cases.ts";

export type Score = {
  /** Expected controls that were mapped. */
  recall: number;
  /** Mapped controls that were expected or acceptable. */
  precision: number;
  /** Expected controls mapped with at least one of the labelled citations. */
  citationHitRate: number;
  /** Model citations pointing at real blocks, before grounding. */
  citationValidityBefore: number;
  /** The same after grounding; anything below 1 means grounding is broken. */
  citationValidityAfter: number;
  /** Control ids (mappings and gaps) that exist in Annex A, before grounding. */
  controlValidityBefore: number;
  dropped: number;
  missed: string[];
  unlabelled: string[];
  mustNotMapHits: string[];
  /** Expected (covered) controls the model also listed as gaps. */
  contradictoryGaps: string[];
};

const ratio = (part: number, whole: number) => (whole === 0 ? 1 : part / whole);

const citationValidity = (analysis: ModelAnalysis, blockIds: ReadonlySet<string>) => {
  const citations = analysis.mappings.flatMap((m) => m.citations);
  return ratio(citations.filter((id) => blockIds.has(id)).length, citations.length);
};

/** Scores one raw model analysis of a sample against its labels. Grounding is applied here. */
export const scoreAnalysis = (
  raw: ModelAnalysis,
  blocks: readonly Block[],
  labels: EvalCase,
): Score => {
  const blockIds = new Set(blocks.map((b) => b.id));
  const grounded = ground(raw, blocks);

  const mapped = new Map(grounded.mappings.map((m) => [m.controlId, m]));
  const expectedIds = new Set(labels.expected.map((e) => e.controlId));
  const allowed = new Set([...expectedIds, ...labels.acceptable]);
  const mappedIds = [...mapped.keys()];

  const hits = labels.expected.filter((e) => mapped.has(e.controlId));
  const citedWell = hits.filter((e) =>
    mapped.get(e.controlId)?.citations.some((id) => e.mustCiteAnyOf.includes(id)),
  );
  const rawControlIds = [...raw.mappings, ...raw.gaps].map((x) => x.controlId);

  return {
    recall: ratio(hits.length, labels.expected.length),
    precision: ratio(mappedIds.filter((id) => allowed.has(id)).length, mappedIds.length),
    citationHitRate: ratio(citedWell.length, labels.expected.length),
    citationValidityBefore: citationValidity(raw, blockIds),
    citationValidityAfter: citationValidity(grounded, blockIds),
    controlValidityBefore: ratio(rawControlIds.filter(isControlId).length, rawControlIds.length),
    dropped: grounded.dropped,
    missed: labels.expected.filter((e) => !mapped.has(e.controlId)).map((e) => e.controlId),
    unlabelled: mappedIds.filter((id) => !allowed.has(id)),
    mustNotMapHits: mappedIds.filter((id) => labels.mustNotMap.includes(id)),
    contradictoryGaps: grounded.gaps.map((g) => g.controlId).filter((id) => expectedIds.has(id)),
  };
};
