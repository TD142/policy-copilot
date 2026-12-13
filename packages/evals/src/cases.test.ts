import { isControlId } from "@policy-copilot/core";
import { importDocx } from "@policy-copilot/importer";
import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { EvalCaseSchema } from "./cases.ts";

const root = new URL("../../../", import.meta.url);
const casesDir = new URL("packages/evals/cases/", root);
const files = (await readdir(casesDir)).filter((f) => f.endsWith(".json"));

describe.each(files)("eval case %s", (file) => {
  it("only uses real control ids and block ids, with no label in two lists", async () => {
    const labels = EvalCaseSchema.parse(
      JSON.parse(await readFile(new URL(file, casesDir), "utf8")),
    );
    const { blocks } = await importDocx(
      await readFile(new URL(`samples/${labels.sample}.docx`, root)),
    );
    const blockIds = new Set(blocks.map((b) => b.id));
    const expected = labels.expected.map((e) => e.controlId);
    const all = [...expected, ...labels.acceptable, ...labels.mustNotMap];

    expect(all.filter((id) => !isControlId(id))).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    expect(
      labels.expected.flatMap((e) => e.mustCiteAnyOf).filter((id) => !blockIds.has(id)),
    ).toEqual([]);
  });
});

it("has 20–30 expected mappings in total", async () => {
  let total = 0;
  for (const file of files) {
    total += EvalCaseSchema.parse(JSON.parse(await readFile(new URL(file, casesDir), "utf8")))
      .expected.length;
  }
  expect(total).toBeGreaterThanOrEqual(20);
  expect(total).toBeLessThanOrEqual(30);
});
