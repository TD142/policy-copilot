// @vitest-environment jsdom
import { findBlockIdProblems, type TipTapNode } from "@policy-copilot/core";
import { importDocx } from "@policy-copilot/importer";
import { Editor } from "@tiptap/core";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { editorExtensions } from "./extensions.ts";

const SAMPLES = ["access-control", "acceptable-use", "incident-management", "supplier-security"];

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

const open = (content: TipTapNode) => {
  editor = new Editor({ extensions: editorExtensions, content });
  return editor;
};

const para = (blockId: string, text: string): TipTapNode => ({
  type: "paragraph",
  attrs: { blockId },
  content: [{ type: "text", text }],
});

const blocks = (e: Editor) =>
  ((e.getJSON() as TipTapNode).content ?? []).map((n) => [
    n.attrs?.blockId,
    n.content?.[0]?.text ?? "",
  ]);

/** Places the cursor inside the text of the `index`th top-level block, `offset` characters in. */
const cursorAt = (e: Editor, index: number, offset: number) => {
  let pos = 0;
  e.state.doc.forEach((node, nodePos, i) => {
    if (i === index) pos = nodePos + 1 + offset;
  });
  e.commands.setTextSelection(pos);
};

describe.each(SAMPLES)("sample %s.docx through the editor", (name) => {
  it("keeps every node, attribute and mark the importer produced", async () => {
    const { content } = await importDocx(
      await readFile(join(import.meta.dirname, `../../../../samples/${name}.docx`)),
    );
    const json = open(content).getJSON();

    expect(json).toMatchObject(content);
    expect(findBlockIdProblems(json)).toEqual([]);
  });
});

describe("BlockId", () => {
  it("keeps the id on the first half of a split and numbers the second half", () => {
    const e = open({ type: "doc", content: [para("b-001", "Hello world"), para("b-002", "Next")] });
    cursorAt(e, 0, 5);
    e.commands.splitBlock();

    expect(blocks(e)).toEqual([
      ["b-001", "Hello"],
      ["b-003", " world"],
      ["b-002", "Next"],
    ]);
  });

  it("leaves the id with the text when Enter is pressed at the start of a paragraph", () => {
    const e = open({ type: "doc", content: [para("b-001", "Cited text")] });
    cursorAt(e, 0, 0);
    e.commands.splitBlock();

    expect(blocks(e)).toEqual([
      ["b-002", ""],
      ["b-001", "Cited text"],
    ]);
  });

  it("gives pasted blocks with clashing or missing ids new ones", () => {
    const e = open({ type: "doc", content: [para("b-001", "Original")] });
    e.commands.insertContentAt(e.state.doc.content.size, [
      para("b-001", "Pasted copy"),
      { type: "paragraph", content: [{ type: "text", text: "No id" }] },
    ]);

    expect(blocks(e)).toEqual([
      ["b-001", "Original"],
      ["b-002", "Pasted copy"],
      ["b-003", "No id"],
    ]);
    expect(findBlockIdProblems(e.getJSON())).toEqual([]);
  });

  it("never reuses the id of a deleted block", () => {
    const e = open({ type: "doc", content: [para("b-001", "Keep"), para("b-002", "Delete me")] });
    const second = e.state.doc.child(0).nodeSize;
    e.commands.deleteRange({ from: second, to: e.state.doc.content.size });
    e.commands.insertContentAt(e.state.doc.content.size, {
      type: "paragraph",
      content: [{ type: "text", text: "New" }],
    });

    expect(blocks(e)).toEqual([
      ["b-001", "Keep"],
      ["b-003", "New"],
    ]);
    expect(e.getJSON().attrs?.highestBlockId).toBe(3);
  });

  it("continues from the highest id the document has ever had", () => {
    const e = open({ type: "doc", attrs: { highestBlockId: 40 }, content: [para("b-001", "A")] });
    e.commands.insertContentAt(e.state.doc.content.size, {
      type: "paragraph",
      content: [{ type: "text", text: "B" }],
    });
    expect(blocks(e).at(-1)).toEqual(["b-041", "B"]);
  });

  it("does not touch ids when nothing structural changes", () => {
    const e = open({ type: "doc", content: [para("b-007", "Keep"), para("b-003", "Order")] });
    cursorAt(e, 0, 4);
    e.commands.insertContent(" me");

    expect(blocks(e)).toEqual([
      ["b-007", "Keep me"],
      ["b-003", "Order"],
    ]);
  });
});

describe("WordOrderedList", () => {
  it("renders the numbering style inline so a and A stay distinct", () => {
    const list = (type: string) => ({
      type: "orderedList",
      attrs: { type },
      content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
    });
    open({ type: "doc", content: [list("a"), list("A"), list("1")] });
    const styles = [...(editor?.view.dom.querySelectorAll("ol") ?? [])].map(
      (ol) => ol.style.listStyleType,
    );
    expect(styles).toEqual(["lower-alpha", "upper-alpha", ""]);
  });
});
