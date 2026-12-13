import type { Score } from "./score.ts";

/**
 * CI fails below these. Grounded citation validity is reported as a sanity check but not gated:
 * it is computed from grounding's own output, so it can only fail if grounding is broken, which
 * the unit tests already cover.
 */
export const THRESHOLDS = { recall: 0.7, precision: 0.7, citationHitRate: 0.7 } as const;

export type SampleResult = { sample: string; runs: Score[] };

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1);
const pct = (value: number) => `${Math.round(value * 100)}%`;

const METRICS = [
  ["Recall", "recall"],
  ["Precision", "precision"],
  ["Citation hits", "citationHitRate"],
  ["Valid citations (raw)", "citationValidityBefore"],
  ["Valid citations (grounded)", "citationValidityAfter"],
  ["Valid control ids (raw)", "controlValidityBefore"],
] as const satisfies readonly (readonly [string, keyof Score])[];

/** Mean of each metric over every run of every sample. */
export const totals = (results: SampleResult[]) => {
  const runs = results.flatMap((r) => r.runs);
  return Object.fromEntries(METRICS.map(([, key]) => [key, mean(runs.map((s) => s[key]))])) as {
    [K in (typeof METRICS)[number][1]]: number;
  };
};

export const failures = (results: SampleResult[]): string[] => {
  const t = totals(results);
  return (Object.keys(THRESHOLDS) as (keyof typeof THRESHOLDS)[])
    .filter((key) => t[key] < THRESHOLDS[key])
    .map((key) => `${key} ${pct(t[key])} is below ${pct(THRESHOLDS[key])}`);
};

/** "A.5.3 (2/3)": how many runs each id appeared in. */
const tally = (lists: string[][]) => {
  const counts = new Map<string, number>();
  for (const id of lists.flat()) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => `${id} (${n}/${lists.length})`).join(", ") || "—";
};

export const renderReport = (
  results: SampleResult[],
  meta: { model: string; date: string; runsPerSample: number },
) => {
  const t = totals(results);
  const header = `| Sample | ${METRICS.map(([label]) => label).join(" | ")} | Dropped |`;
  const divider = `|---|${METRICS.map(() => "---:").join("|")}|---:|`;
  const row = (sample: string, runs: Score[]) =>
    `| ${sample} | ${METRICS.map(([, key]) => pct(mean(runs.map((s) => s[key])))).join(" | ")} | ${mean(runs.map((s) => s.dropped)).toFixed(1)} |`;
  const failed = failures(results);

  return [
    "# Eval report",
    "",
    `Model \`${meta.model}\` · ${meta.date} · ${meta.runsPerSample} runs per sample, figures are means.`,
    "",
    "Labels are hand-written for this repo's sample policies by the developer, not by an auditor.",
    "",
    header,
    divider,
    ...results.map((r) => row(r.sample, r.runs)),
    `| **All** | ${METRICS.map(([, key]) => `**${pct(t[key])}**`).join(" | ")} | |`,
    "",
    `Thresholds: recall ≥ ${pct(THRESHOLDS.recall)}, precision ≥ ${pct(THRESHOLDS.precision)}, citation hits ≥ ${pct(THRESHOLDS.citationHitRate)}.`,
    failed.length ? `**Failed:** ${failed.join("; ")}.` : "**All thresholds met.**",
    "",
    "## Details",
    "",
    "Counts are runs out of the total for that sample.",
    "",
    ...results.flatMap((r) => [
      `### ${r.sample}`,
      "",
      `- Missed expected controls: ${tally(r.runs.map((s) => s.missed))}`,
      `- Mapped but unlabelled: ${tally(r.runs.map((s) => s.unlabelled))}`,
      `- Mapped but must not be: ${tally(r.runs.map((s) => s.mustNotMapHits))}`,
      `- Listed as a gap although expected as covered: ${tally(r.runs.map((s) => s.contradictoryGaps))}`,
      "",
    ]),
  ].join("\n");
};
