/**
 * Runs the analysis on every labelled sample and scores it, then checks that accepting a
 * suggestion closes the gap it was written for. Writes report.md.
 * Usage: pnpm evals   (needs AWS credentials for Bedrock; EVAL_RUNS sets runs per sample)
 * Exits non-zero if a threshold is missed.
 */
import {
  applySuggestionToBlocks,
  type Block,
  checkSuggestion,
  controls,
  ground,
  type GroundedAnalysis,
} from "@policy-copilot/core";
import { importDocx } from "@policy-copilot/importer";
import { createAnalyser } from "@policy-copilot/llm";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { type EvalCase, EvalCaseSchema } from "../src/cases.ts";
import { type ClosureAttempt, closureTargets, scoreClosure } from "../src/closure.ts";
import { failures, renderReport, type SampleResult } from "../src/report.ts";
import { scoreAnalysis } from "../src/score.ts";

const root = new URL("../../../", import.meta.url);
const casesDir = new URL("packages/evals/cases/", root);
const runsPerSample = Number(process.env.EVAL_RUNS ?? 3);
const closureTargetsPerSample = 3;
// Batch work, so ride out Bedrock throttling rather than fail the run.
const analyser = createAnalyser({ model: process.env.ANALYSIS_MODEL || undefined, maxRetries: 8 });

const cases = await Promise.all(
  (await readdir(casesDir))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map(async (f) =>
      EvalCaseSchema.parse(JSON.parse(await readFile(new URL(f, casesDir), "utf8"))),
    ),
);

/** Accepts a suggestion for each target, re-analyses and scores whether the gap closed. */
const checkClosure = async (
  sample: string,
  title: string,
  blocks: readonly Block[],
  before: GroundedAnalysis,
): Promise<ClosureAttempt[]> => {
  const attempts: ClosureAttempt[] = [];
  for (const target of closureTargets(before, closureTargetsPerSample)) {
    const control = controls.find((c) => c.id === target.controlId);
    if (!control) throw new Error(`Grounding let through unknown control ${target.controlId}.`);
    const current = before.mappings.find((m) => m.controlId === target.controlId);
    const { suggestion } = await analyser.suggest({ title, blocks, control, current });
    if (checkSuggestion(suggestion, blocks)) {
      attempts.push({ sample, ...target, outcome: "rejected", lost: [] });
      continue;
    }
    const changed = applySuggestionToBlocks(blocks, suggestion);
    const { analysis } = await analyser.analyse({ title, blocks: changed.blocks });
    const after = ground(analysis, changed.blocks);
    attempts.push({
      sample,
      ...target,
      ...scoreClosure(target, before, after, changed.changedBlockId),
    });
    console.error(`${sample}: closure ${target.controlId} done`);
  }
  return attempts;
};

let answeredBy = analyser.model;

const evaluateSample = async (labels: EvalCase) => {
  const imported = await importDocx(await readFile(new URL(`samples/${labels.sample}.docx`, root)));
  const title = imported.title ?? labels.sample;
  const { blocks } = imported;
  const runs = [];
  let first: GroundedAnalysis | undefined;
  for (let i = 0; i < runsPerSample; i++) {
    const { analysis, model } = await analyser.analyse({ title, blocks });
    answeredBy = model;
    first ??= ground(analysis, blocks);
    runs.push(scoreAnalysis(analysis, blocks, labels));
    console.error(`${labels.sample}: run ${i + 1}/${runsPerSample} done`);
  }
  const closure = first ? await checkClosure(labels.sample, title, blocks, first) : [];
  return { result: { sample: labels.sample, runs } satisfies SampleResult, closure };
};

// One sample at a time: in parallel they trip Bedrock's per-minute token quota.
const samples = [];
for (const labels of cases) samples.push(await evaluateSample(labels));
const results = samples.map((s) => s.result);
const closure = samples.flatMap((s) => s.closure);

const report = renderReport(results, closure, {
  model: answeredBy,
  date: new Date().toISOString().slice(0, 10),
  runsPerSample,
});
await writeFile(new URL("packages/evals/report.md", root), `${report}\n`);
console.log(report);

const failed = failures(results, closure);
if (failed.length) {
  console.error(`\nEval thresholds missed: ${failed.join("; ")}`);
  process.exit(1);
}
