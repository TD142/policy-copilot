// @vitest-environment jsdom
import type { TipTapNode } from "@policy-copilot/core";
import { Editor } from "@tiptap/core";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setHighlightedBlock, showBlock } from "./citations.ts";
import { editorExtensions } from "./extensions.ts";

const para = (blockId: string, text: string): TipTapNode => ({
  type: "paragraph",
  attrs: { blockId },
  content: [{ type: "text", text }],
});

let editor: Editor | undefined;
afterEach(() => editor?.destroy());
beforeAll(() => {
  // jsdom has no layout, so no scrolling.
  Element.prototype.scrollIntoView = () => {};
});

const open = () => {
  editor = new Editor({
    extensions: editorExtensions,
    content: { type: "doc", content: [para("b-001", "One"), para("b-002", "Two")] },
  });
  return editor;
};

const highlighted = (e: Editor) =>
  [...e.view.dom.querySelectorAll(".citation-highlight")].map((el) =>
    el.getAttribute("data-block-id"),
  );

describe("citation highlight", () => {
  it("highlights the cited block without changing the document", () => {
    const e = open();
    const before = e.getJSON();
    let updates = 0;
    e.on("update", () => updates++);

    expect(showBlock(e, "b-002")).toBe(true);

    expect(highlighted(e)).toEqual(["b-002"]);
    expect(e.getJSON()).toEqual(before);
    expect(updates).toBe(0);
    expect(e.can().undo()).toBe(false);
  });

  it("moves to the next citation and clears", () => {
    const e = open();
    showBlock(e, "b-001");
    showBlock(e, "b-002");
    expect(highlighted(e)).toEqual(["b-002"]);
    setHighlightedBlock(e, null);
    expect(highlighted(e)).toEqual([]);
  });

  it("reports a citation whose block has been deleted", () => {
    expect(showBlock(open(), "b-999")).toBe(false);
  });
});
