/**
 * Runs the analysis on one .docx and reports what the model got wrong before grounding.
 * Usage: pnpm analyse:sample [path/to/policy.docx]   (needs AWS_PROFILE and AWS_REGION in .env)
 */
import { isControlId } from "@policy-copilot/core";
import { importDocx } from "@policy-copilot/importer";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { createAnalyser } from "../src/index.ts";

const path = resolve(
  process.env.INIT_CWD ?? process.cwd(),
  process.argv[2] ?? "samples/access-control.docx",
);
const doc = await importDocx(await readFile(path));
const analyser = createAnalyser({ model: process.env.ANALYSIS_MODEL || undefined });

const started = Date.now();
const { analysis, model, usage } = await analyser.analyse({
  title: doc.title ?? basename(path, ".docx"),
  blocks: doc.blocks,
});

const blockIds = new Set(doc.blocks.map((b) => b.id));
const citations = analysis.mappings.flatMap((m) => m.citations);
const unknownControls = [...analysis.mappings, ...analysis.gaps].filter(
  (x) => !isControlId(x.controlId),
);

console.log(JSON.stringify(analysis, null, 2));
console.table({
  model,
  seconds: (Date.now() - started) / 1000,
  blocks: doc.blocks.length,
  mappings: analysis.mappings.length,
  gaps: analysis.gaps.length,
  "unknown control ids": unknownControls.length,
  "unknown citations": citations.filter((c) => !blockIds.has(c)).length,
  "mappings without citations": analysis.mappings.filter((m) => !m.citations.length).length,
  "input tokens": usage.input_tokens,
  "cache read tokens": usage.cache_read_input_tokens ?? 0,
  "cache write tokens": usage.cache_creation_input_tokens ?? 0,
  "output tokens": usage.output_tokens,
});
