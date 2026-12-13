/**
 * Runs the analysis on every labelled sample, scores it and writes report.md.
 * Usage: pnpm evals   (needs AWS credentials for Bedrock; EVAL_RUNS sets runs per sample)
 * Exits non-zero if a threshold is missed.
 */
import { importDocx } from "@policy-copilot/importer";
import { createAnalyser } from "@policy-copilot/llm";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { EvalCaseSchema } from "../src/cases.ts";
import { failures, renderReport, type SampleResult } from "../src/report.ts";
import { scoreAnalysis } from "../src/score.ts";

const root = new URL("../../../", import.meta.url);
const casesDir = new URL("packages/evals/cases/", root);
const runsPerSample = Number(process.env.EVAL_RUNS ?? 3);
const analyser = createAnalyser({ model: process.env.ANALYSIS_MODEL || undefined });

const cases = await Promise.all(
  (await readdir(casesDir))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map(async (f) =>
      EvalCaseSchema.parse(JSON.parse(await readFile(new URL(f, casesDir), "utf8"))),
    ),
);

let answeredBy = analyser.model;
const results: SampleResult[] = await Promise.all(
  cases.map(async (labels) => {
    const { title, blocks } = await importDocx(
      await readFile(new URL(`samples/${labels.sample}.docx`, root)),
    );
    const runs = [];
    for (let i = 0; i < runsPerSample; i++) {
      const { analysis, model } = await analyser.analyse({ title: title ?? labels.sample, blocks });
      answeredBy = model;
      runs.push(scoreAnalysis(analysis, blocks, labels));
      console.error(`${labels.sample}: run ${i + 1}/${runsPerSample} done`);
    }
    return { sample: labels.sample, runs };
  }),
);

const report = renderReport(results, {
  model: answeredBy,
  date: new Date().toISOString().slice(0, 10),
  runsPerSample,
});
await writeFile(new URL("packages/evals/report.md", root), `${report}\n`);
console.log(report);

const failed = failures(results);
if (failed.length) {
  console.error(`\nEval thresholds missed: ${failed.join("; ")}`);
  process.exit(1);
}
