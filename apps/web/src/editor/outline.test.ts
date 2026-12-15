// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { editorExtensions } from "./extensions.ts";
import { outlineOf } from "./outline.ts";

const heading = (level: number, blockId: string, text: string) => ({
  type: "heading",
  attrs: { level, blockId },
  content: text ? [{ type: "text", text }] : [],
});

describe("outlineOf", () => {
  it("lists headings in order with their level, skipping empty ones and body text", () => {
    const editor = new Editor({
      extensions: editorExtensions,
      content: {
        type: "doc",
        content: [
          heading(1, "b-001", "Access Control Policy"),
          {
            type: "paragraph",
            attrs: { blockId: "b-002" },
            content: [{ type: "text", text: "Intro" }],
          },
          heading(2, "b-003", "1. Purpose"),
          heading(3, "b-004", ""),
          heading(3, "b-005", "1.1 Scope"),
        ],
      },
    });
    expect(outlineOf(editor.state.doc)).toEqual([
      { blockId: "b-001", level: 1, text: "Access Control Policy" },
      { blockId: "b-003", level: 2, text: "1. Purpose" },
      { blockId: "b-005", level: 3, text: "1.1 Scope" },
    ]);
    editor.destroy();
  });
});
