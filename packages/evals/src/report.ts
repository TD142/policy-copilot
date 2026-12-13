import type { ClosureAttempt } from "./closure.ts";
import type { Score } from "./score.ts";

/**
 * CI fails below these. Grounded citation validity is reported as a sanity check but not gated:
 * it is computed from grounding's own output, so it can only fail if grounding is broken, which
 * the unit tests already cover.
 */
export const THRESHOLDS = { recall: 0.7, precision: 0.7, citationHitRate: 0.7 } as const;

/** Share of accepted suggestions that must leave their control covered, citing the new text. */
export const CLOSURE_THRESHOLD = 0.7;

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

export const closureRate = (attempts: readonly ClosureAttempt[]) =>
  attempts.length ? attempts.filter((a) => a.outcome === "closed").length / attempts.length : 1;

export const failures = (results: SampleResult[], closure: readonly ClosureAttempt[]): string[] => {
  const t = totals(results);
  const missed = (Object.keys(THRESHOLDS) as (keyof typeof THRESHOLDS)[])
    .filter((key) => t[key] < THRESHOLDS[key])
    .map((key) => `${key} ${pct(t[key])} is below ${pct(THRESHOLDS[key])}`);
  const rate = closureRate(closure);
  if (rate < CLOSURE_THRESHOLD)
    missed.push(`gaps closed ${pct(rate)} is below ${pct(CLOSURE_THRESHOLD)}`);
  return missed;
};

const renderClosure = (attempts: readonly ClosureAttempt[]) => [
  "## Closing gaps",
  "",
  "For up to three gaps or partial mappings per sample (from the first run), the suggested " +
    "wording is accepted and the policy analysed again. **Closed** means the control is now " +
    "covered and cites the new text; **improved** means a gap became a partial mapping; " +
    "**uncited** means it was mapped, but not because of the new text; **rejected** means " +
    "the suggestion failed the anchor check. **Lost** lists controls the re-analysis no " +
    "longer maps, which includes the analysis's own run-to-run variation.",
  "",
  `Closed: **${pct(closureRate(attempts))}** of ${attempts.length} (threshold ${pct(CLOSURE_THRESHOLD)}).`,
  "",
  "| Sample | Control | Was | Outcome | Lost |",
  "|---|---|---|---|---|",
  ...attempts.map(
    (a) =>
      `| ${a.sample} | ${a.controlId} | ${a.startedAs} | ${a.outcome} | ${a.lost.join(", ") || "—"} |`,
  ),
  "",
];

/** "A.5.3 (2/3)": how many runs each id appeared in. */
const tally = (lists: string[][]) => {
  const counts = new Map<string, number>();
  for (const id of lists.flat()) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => `${id} (${n}/${lists.length})`).join(", ") || "—";
};

export const renderReport = (
  results: SampleResult[],
  closure: readonly ClosureAttempt[],
  meta: { model: string; date: string; runsPerSample: number },
) => {
  const t = totals(results);
  const header = `| Sample | ${METRICS.map(([label]) => label).join(" | ")} | Dropped |`;
  const divider = `|---|${METRICS.map(() => "---:").join("|")}|---:|`;
  const row = (sample: string, runs: Score[]) =>
    `| ${sample} | ${METRICS.map(([, key]) => pct(mean(runs.map((s) => s[key])))).join(" | ")} | ${mean(runs.map((s) => s.dropped)).toFixed(1)} |`;
  const failed = failures(results, closure);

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
    `Thresholds: recall ≥ ${pct(THRESHOLDS.recall)}, precision ≥ ${pct(THRESHOLDS.precision)}, citation hits ≥ ${pct(THRESHOLDS.citationHitRate)}, gaps closed ≥ ${pct(CLOSURE_THRESHOLD)}.`,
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
    ...renderClosure(closure),
  ].join("\n");
};
