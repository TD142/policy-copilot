import { z } from "zod";
import { controls } from "./framework/index.ts";
import type { Gap, Mapping } from "./schemas.ts";

export const CoverageStatusSchema = z.enum(["covered", "partial", "gap", "unaddressed"]);
export type CoverageStatus = z.infer<typeof CoverageStatusSchema>;

export const CoverageSchema = z.object({
  policies: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      /** "none": never analysed. "stale": analysed, but the text has changed since. */
      analysis: z.enum(["current", "stale", "none"]),
      /** When the latest analysis ran; null if never. */
      analysedAt: z.iso.datetime().nullable(),
    }),
  ),
  controls: z.array(
    z.object({
      controlId: z.string(),
      status: CoverageStatusSchema,
      coveredBy: z.array(
        z.object({ documentId: z.string(), coverage: z.enum(["covered", "partial"]) }),
      ),
      /** Policies whose analysis lists the control as relevant but missing. */
      gapIn: z.array(z.string()),
    }),
  ),
  totals: z.record(CoverageStatusSchema, z.number().int()),
});
export type Coverage = z.infer<typeof CoverageSchema>;

export type PolicyAnalysis = {
  id: string;
  title: string;
  analysis: {
    mappings: readonly Mapping[];
    gaps: readonly Gap[];
    current: boolean;
    createdAt: string;
  } | null;
};

/**
 * Every Annex A control, in order, with its best coverage across all policies' latest analyses:
 * covered by any policy beats partial, partial beats a gap, and "unaddressed" means no analysis
 * mentions it at all. Stale analyses still count; the policy list says which they are.
 */
export const buildCoverage = (policies: readonly PolicyAnalysis[]): Coverage => {
  const rows = controls.map((control) => {
    const coveredBy = policies.flatMap((p) => {
      const mapping = p.analysis?.mappings.find((m) => m.controlId === control.id);
      return mapping ? [{ documentId: p.id, coverage: mapping.coverage }] : [];
    });
    const gapIn = policies
      .filter((p) => p.analysis?.gaps.some((g) => g.controlId === control.id))
      .map((p) => p.id);
    const status: CoverageStatus = coveredBy.some((c) => c.coverage === "covered")
      ? "covered"
      : coveredBy.length
        ? "partial"
        : gapIn.length
          ? "gap"
          : "unaddressed";
    return { controlId: control.id, status, coveredBy, gapIn };
  });

  const totals = { covered: 0, partial: 0, gap: 0, unaddressed: 0 };
  for (const row of rows) totals[row.status]++;

  return {
    policies: policies.map((p) => ({
      id: p.id,
      title: p.title,
      analysis: !p.analysis ? "none" : p.analysis.current ? "current" : "stale",
      analysedAt: p.analysis?.createdAt ?? null,
    })),
    controls: rows,
    totals,
  };
};
