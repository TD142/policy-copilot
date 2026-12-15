import {
  ThemeSchema,
  type Control,
  type Coverage,
  type CoverageStatus,
  type Gap,
  type Mapping,
  type Theme,
} from "@policy-copilot/core";

export type ThemeGroup<T> = { theme: Theme; items: (T & { control: Control })[] };

/**
 * Groups mappings or gaps by Annex A theme, in Annex A order, with each control's details
 * attached. Items for unknown controls are left out (grounding already removes them).
 */
export const groupByTheme = <T extends Mapping | Gap>(
  items: readonly T[],
  controls: readonly Control[],
): ThemeGroup<T>[] => {
  const order = new Map(controls.map((c, index) => [c.id, index]));
  const byId = new Map(controls.map((c) => [c.id, c]));
  const known = items
    .flatMap((item) => {
      const control = byId.get(item.controlId);
      return control ? [{ ...item, control }] : [];
    })
    .sort((a, b) => (order.get(a.controlId) ?? 0) - (order.get(b.controlId) ?? 0));

  const groups: ThemeGroup<T>[] = [];
  for (const item of known) {
    const last = groups.at(-1);
    if (last?.theme === item.control.theme) last.items.push(item);
    else groups.push({ theme: item.control.theme, items: [item] });
  }
  return groups;
};

export type CoverageRow = Coverage["controls"][number] & { control: Control };

/** Coverage rows grouped by theme in Annex A order, optionally only those with one status. */
export const coverageByTheme = (
  coverage: Coverage,
  controls: readonly Control[],
  status: CoverageStatus | null,
): { theme: Theme; rows: CoverageRow[] }[] => {
  const byId = new Map(coverage.controls.map((row) => [row.controlId, row]));
  const groups: { theme: Theme; rows: CoverageRow[] }[] = [];
  for (const control of controls) {
    const row = byId.get(control.id);
    if (!row || (status && row.status !== status)) continue;
    const last = groups.at(-1);
    if (last?.theme === control.theme) last.rows.push({ ...row, control });
    else groups.push({ theme: control.theme, rows: [{ ...row, control }] });
  }
  return groups;
};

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
