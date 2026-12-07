import type { TipTapNode } from "@policy-copilot/core";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { importDocx } from "./index.ts";

const SAMPLES = ["access-control", "acceptable-use", "incident-management", "supplier-security"];

const blockIds = (node: TipTapNode): string[] => [
  ...(typeof node.attrs?.blockId === "string" ? [node.attrs.blockId] : []),
  ...(node.content ?? []).flatMap(blockIds),
];

const ATTRS = ["blockId", "level", "start", "type", "colspan"];
const FLAGS = ["keepNext", "keepLines", "widowControl"];

/** One line per node: type, key attributes and set flags, then text with marks shown inline. */
const outline = (node: TipTapNode, depth = 0): string[] => {
  const attrs = node.attrs ?? {};
  const shown = ATTRS.filter((k) => attrs[k] !== undefined).map((k) => `${k}=${String(attrs[k])}`);
  const flags = FLAGS.filter((k) => attrs[k] === true);
  const inline = (node.content ?? []).filter((c) => c.type === "text" || c.type === "hardBreak");
  const text = inline
    .map((c) =>
      c.type === "hardBreak"
        ? "⏎"
        : c.marks?.length
          ? `[${c.marks.map((m) => m.type).join("+")}:${c.text}]`
          : c.text,
    )
    .join("");
  const head = [node.type, ...shown, ...flags].join(" ") + (text ? ` | ${text}` : "");
  const blocks = (node.content ?? []).filter((c) => !inline.includes(c));
  return ["  ".repeat(depth) + head, ...blocks.flatMap((c) => outline(c, depth + 1))];
};

describe.each(SAMPLES)("sample policy %s.docx", (name) => {
  const load = async () =>
    importDocx(await readFile(new URL(`../../../samples/${name}.docx`, import.meta.url)));

  it("imports with no warnings and a title", async () => {
    const result = await load();
    expect(result.warnings).toEqual([]);
    expect(result.title).toMatch(/Policy$/);
  });

  it("numbers blocks b-001, b-002… in document order with no gaps or repeats", async () => {
    const ids = blockIds((await load()).content);
    expect(ids).toEqual(ids.map((_, i) => `b-${String(i + 1).padStart(3, "0")}`));
  });

  it("matches the snapshot", async () => {
    const { title, content } = await load();
    expect(`title: ${title}\n${outline(content).join("\n")}`).toMatchSnapshot();
  });
});
