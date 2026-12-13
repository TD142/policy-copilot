import type { TipTapNode } from "@policy-copilot/core";
import { importDocx } from "@policy-copilot/importer";
import JSZip from "jszip";
import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { exportDocx } from "./index.ts";

const samples = new URL("../../../samples/", import.meta.url);

const roundTrip = async (doc: TipTapNode) => importDocx(await exportDocx(doc));

const text = (value: string, ...marks: string[]): TipTapNode => ({
  type: "text",
  text: value,
  ...(marks.length && { marks: marks.map((type) => ({ type })) }),
});
const para = (...content: TipTapNode[]): TipTapNode => ({
  type: "paragraph",
  attrs: { keepNext: false, keepLines: false, widowControl: true },
  content,
});
const doc = (...content: TipTapNode[]): TipTapNode => ({ type: "doc", content });
const item = (...content: TipTapNode[]): TipTapNode => ({ type: "listItem", content });

const documentXml = async (node: TipTapNode) =>
  (await JSZip.loadAsync(await exportDocx(node))).file("word/document.xml")?.async("string");

describe("exportDocx", () => {
  it("round-trips every sample policy exactly", async () => {
    const files = (await readdir(samples)).filter((f) => /^[^~].*\.docx$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const original = await importDocx(await readFile(new URL(file, samples)));
      const again = await roundTrip(original.content);
      expect(again.content, file).toEqual(original.content);
      expect(again.title, file).toBe(original.title);
      expect(again.warnings, file).toEqual([]);
    }
  });

  it("keeps headings, marks, breaks, tabs and Word's paragraph rules", async () => {
    const source = doc(
      {
        type: "heading",
        attrs: { level: 2, keepNext: true, keepLines: true, widowControl: false },
        content: [text("Scope")],
      },
      para(
        text("Bold", "bold"),
        text(" and "),
        text("all three", "bold", "italic", "underline"),
        { type: "hardBreak" },
        text("a\ttab & <escapes>"),
      ),
      { type: "pageBreak" },
      para(text("After the break.")),
    );
    const { content } = await roundTrip(source);
    expect(content.content?.map((n) => n.type)).toEqual([
      "heading",
      "paragraph",
      "pageBreak",
      "paragraph",
    ]);
    expect(content.content?.[0]?.attrs).toMatchObject({
      level: 2,
      keepNext: true,
      keepLines: true,
      widowControl: false,
    });
    expect(content.content?.[1]?.content).toEqual(source.content?.[1]?.content);
  });

  it("numbers each list on its own and keeps nesting, starts and letter formats", async () => {
    const source = doc(
      {
        type: "orderedList",
        attrs: { start: 3, type: "a" },
        content: [
          item(para(text("Third")), {
            type: "bulletList",
            content: [item(para(text("Nested bullet")))],
          }),
          item(para(text("Fourth"))),
        ],
      },
      para(text("Between.")),
      { type: "orderedList", attrs: { start: 1, type: "1" }, content: [item(para(text("One")))] },
    );
    const { content } = await roundTrip(source);
    const [first, , second] = content.content ?? [];
    expect(first).toMatchObject({ type: "orderedList", attrs: { start: 3, type: "a" } });
    expect(first?.content?.[0]?.content?.[1]?.type).toBe("bulletList");
    expect(first?.content).toHaveLength(2);
    expect(second).toMatchObject({ type: "orderedList", attrs: { start: 1, type: "1" } });
  });

  it("writes tables with header rows and merged columns", async () => {
    const cell = (type: string, value: string, colspan = 1): TipTapNode => ({
      type,
      ...(colspan > 1 && { attrs: { colspan } }),
      content: [para(text(value))],
    });
    const source = doc({
      type: "table",
      content: [
        { type: "tableRow", content: [cell("tableHeader", "Role"), cell("tableHeader", "Duty")] },
        { type: "tableRow", content: [cell("tableCell", "Everyone, every duty", 2)] },
      ],
    });
    const { content } = await roundTrip(source);
    expect(content.content?.[0]).toMatchObject({
      type: "table",
      content: [
        { content: [{ type: "tableHeader" }, { type: "tableHeader" }] },
        { content: [{ type: "tableCell", attrs: { colspan: 2 } }] },
      ],
    });
  });

  it("keeps the text of editor-only blocks", async () => {
    const source = doc(
      { type: "blockquote", content: [para(text("Quoted."))] },
      { type: "codeBlock", content: [text("line 1\nline 2")] },
      { type: "horizontalRule" },
      {
        ...para(text("Kept.")),
        attrs: { blockId: "b-042", keepNext: false, keepLines: false, widowControl: true },
      },
    );
    const { blocks } = await roundTrip(source);
    expect(blocks.map((b) => b.text)).toEqual(["Quoted.", "line 1\nline 2", "Kept."]);
  });

  it("writes web links as hyperlinks and leaves other links as text", async () => {
    const link = (href: string): TipTapNode => ({
      type: "text",
      text: href,
      marks: [{ type: "link", attrs: { href } }],
    });
    const xml = await documentXml(
      doc(para(link("https://example.com/a?b=1&c=2"), link("javascript:alert(1)"))),
    );
    expect(xml?.match(/<w:hyperlink /g)).toHaveLength(1);
    const zip = await JSZip.loadAsync(
      await exportDocx(doc(para(link("https://example.com/a?b=1&c=2")))),
    );
    expect(await zip.file("word/_rels/document.xml.rels")?.async("string")).toContain(
      'Target="https://example.com/a?b=1&amp;c=2" TargetMode="External"',
    );
  });

  it("drops characters XML cannot hold", async () => {
    const { blocks } = await roundTrip(doc(para(text("bell\u0007 gone"))));
    expect(blocks[0]?.text).toBe("bell gone");
  });
});
