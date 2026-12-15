import type { Coverage } from "./coverage.ts";
import { ThemeSchema, type Control, type Theme } from "./schemas.ts";

export type PolicyCounts = { covered: number; partial: number; gaps: number };

/** Per policy, how many controls its latest analysis covers, partly covers, or flags as gaps. */
export const countsByPolicy = (coverage: Coverage): Map<string, PolicyCounts> => {
  const counts = new Map<string, PolicyCounts>();
  const of = (id: string) => {
    const existing = counts.get(id);
    if (existing) return existing;
    const fresh = { covered: 0, partial: 0, gaps: 0 };
    counts.set(id, fresh);
    return fresh;
  };
  for (const row of coverage.controls) {
    for (const { documentId, coverage: level } of row.coveredBy) {
      of(documentId)[level === "covered" ? "covered" : "partial"] += 1;
    }
    for (const id of row.gapIn) of(id).gaps += 1;
  }
  return counts;
};

export type ThemeTotals = { theme: Theme; totals: Coverage["totals"]; controls: number };

/** Coverage totals for each Annex A theme, in Annex A order. */
export const totalsByTheme = (coverage: Coverage, controls: readonly Control[]): ThemeTotals[] => {
  const themeOf = new Map(controls.map((c) => [c.id, c.theme]));
  return ThemeSchema.options.map((theme) => {
    const totals = { covered: 0, partial: 0, gap: 0, unaddressed: 0 };
    for (const row of coverage.controls) {
      if (themeOf.get(row.controlId) === theme) totals[row.status] += 1;
    }
    const count = Object.values(totals).reduce((a, b) => a + b, 0);
    return { theme, totals, controls: count };
  });
};

/** For each policy, how many controls in each theme its latest analysis maps (fully or partly). */
export const mappedByPolicyAndTheme = (
  coverage: Coverage,
  controls: readonly Control[],
): Map<string, Record<Theme, number>> => {
  const themeOf = new Map(controls.map((c) => [c.id, c.theme]));
  const result = new Map<string, Record<Theme, number>>();
  for (const row of coverage.controls) {
    const theme = themeOf.get(row.controlId);
    if (!theme) continue;
    for (const { documentId } of row.coveredBy) {
      const counts = result.get(documentId) ?? {
        Organizational: 0,
        People: 0,
        Physical: 0,
        Technological: 0,
      };
      counts[theme] += 1;
      result.set(documentId, counts);
    }
  }
  return result;
};
