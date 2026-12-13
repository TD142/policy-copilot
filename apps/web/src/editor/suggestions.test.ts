// @vitest-environment jsdom
import type { Suggestion, TipTapNode } from "@policy-copilot/core";
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { editorExtensions } from "./extensions.ts";
import { applySuggestion, canApply, setSuggestions } from "./suggestions.ts";

const para = (blockId: string, text: string): TipTapNode => ({
  type: "paragraph",
  attrs: { blockId },
  content: [{ type: "text", text }],
});

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

const open = () => {
  editor = new Editor({
    extensions: editorExtensions,
    content: { type: "doc", content: [para("b-001", "One"), para("b-002", "Two")] },
  });
  return editor;
};

const suggestion = (kind: "insert" | "replace", anchorBlockId: string): Suggestion => ({
  kind,
  anchorBlockId,
  text: "Suggested text.",
  rationale: "Why.",
  controlId: "A.5.17",
  model: "fake",
});

const blocks = (e: Editor) =>
  ((e.getJSON() as TipTapNode).content ?? []).map((n) => [n.attrs?.blockId, n.content?.[0]?.text]);

describe("suggestions", () => {
  it("shows pending suggestions without changing the document", () => {
    const e = open();
    const before = e.getJSON();

    setSuggestions(e, [suggestion("replace", "b-001"), suggestion("insert", "b-002")]);

    expect(e.getJSON()).toEqual(before);
    expect(e.view.dom.querySelector(".suggestion-replaced")?.getAttribute("data-block-id")).toBe(
      "b-001",
    );
    expect(
      [...e.view.dom.querySelectorAll(".suggestion-text")].map((el) => el.textContent),
    ).toEqual(["Suggested text.", "Suggested text."]);
  });

  it("clears the overlay when suggestions are removed", () => {
    const e = open();
    setSuggestions(e, [suggestion("insert", "b-001")]);
    setSuggestions(e, []);
    expect(e.view.dom.querySelector(".suggestion-card")).toBeNull();
  });

  it("applies a rewrite in place, keeping the block id so citations stay valid", () => {
    const e = open();
    expect(applySuggestion(e, suggestion("replace", "b-001"))).toBe(true);
    expect(blocks(e)).toEqual([
      ["b-001", "Suggested text."],
      ["b-002", "Two"],
    ]);
  });

  it("applies an addition as a new paragraph with a new block id", () => {
    const e = open();
    applySuggestion(e, suggestion("insert", "b-001"));
    expect(blocks(e)).toEqual([
      ["b-001", "One"],
      ["b-003", "Suggested text."],
      ["b-002", "Two"],
    ]);
  });

  it("can be undone like any edit", () => {
    const e = open();
    const before = e.getJSON().content;
    applySuggestion(e, suggestion("replace", "b-002"));
    e.commands.undo();
    // The text comes back; the record of the highest block id ever used deliberately doesn't.
    expect(e.getJSON().content).toEqual(before);
  });

  it("refuses a suggestion whose anchor has been deleted", () => {
    const e = open();
    const orphan = suggestion("insert", "b-009");
    expect(canApply(e, orphan)).toBe(false);
    expect(applySuggestion(e, orphan)).toBe(false);
  });
});
