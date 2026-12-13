import type { Suggestion } from "@policy-copilot/core";
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const suggestionsKey = new PluginKey<readonly Suggestion[]>("suggestions");

/** Fired on the editor's DOM element when Accept or Reject is clicked inside the document. */
export const SUGGESTION_ACTION_EVENT = "suggestion-action";
export type SuggestionAction = { controlId: string; action: "accept" | "reject" };

const findBlock = (state: EditorState, blockId: string) => {
  let found: { node: PmNode; pos: number } | null = null;
  state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.attrs.blockId === blockId) found = { node, pos };
    return true;
  });
  return found as { node: PmNode; pos: number } | null;
};

const button = (label: string, detail: SuggestionAction, primary: boolean) => {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  el.className = primary ? "suggestion-accept" : "suggestion-reject";
  el.addEventListener("click", () => {
    el.dispatchEvent(new CustomEvent(SUGGESTION_ACTION_EVENT, { detail, bubbles: true }));
  });
  return el;
};

/** The proposed wording, shown under its anchor block. Not part of the document. */
const card = (suggestion: Suggestion) => {
  const root = document.createElement("div");
  root.className = "suggestion-card";
  root.contentEditable = "false";

  const label = document.createElement("div");
  label.className = "suggestion-label";
  label.textContent = `${suggestion.kind === "replace" ? "Suggested rewrite" : "Suggested addition"} · ${suggestion.controlId}`;

  const text = document.createElement("p");
  text.className = "suggestion-text";
  text.textContent = suggestion.text;

  const actions = document.createElement("div");
  actions.className = "suggestion-actions";
  const { controlId } = suggestion;
  actions.append(
    button("Accept", { controlId, action: "accept" }, true),
    button("Reject", { controlId, action: "reject" }, false),
  );

  root.append(label, text, actions);
  return root;
};

/**
 * Shows pending suggestions in place, like tracked changes: a rewrite strikes through the
 * current block, and the proposed wording appears beneath its anchor. Decorations only, so
 * nothing reaches the saved document until a suggestion is accepted.
 */
export const Suggestions = Extension.create({
  name: "suggestions",

  addProseMirrorPlugins() {
    return [
      new Plugin<readonly Suggestion[]>({
        key: suggestionsKey,
        state: {
          init: () => [],
          apply: (tr, current) =>
            (tr.getMeta(suggestionsKey) as readonly Suggestion[] | undefined) ?? current,
        },
        props: {
          decorations: (state) => {
            const decorations: Decoration[] = [];
            for (const suggestion of suggestionsKey.getState(state) ?? []) {
              const anchor = findBlock(state, suggestion.anchorBlockId);
              if (!anchor) continue;
              const end = anchor.pos + anchor.node.nodeSize;
              if (suggestion.kind === "replace") {
                decorations.push(
                  Decoration.node(anchor.pos, end, { class: "suggestion-replaced" }),
                );
              }
              decorations.push(
                Decoration.widget(end, () => card(suggestion), {
                  key: `${suggestion.controlId}:${suggestion.kind}:${suggestion.text}`,
                  side: 1,
                  stopEvent: () => true,
                  ignoreSelection: true,
                }),
              );
            }
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});

export const setSuggestions = (editor: Editor, suggestions: readonly Suggestion[]) => {
  editor.view.dispatch(
    editor.state.tr.setMeta(suggestionsKey, suggestions).setMeta("addToHistory", false),
  );
};

/** Whether the suggestion's anchor block is still in the document. */
export const canApply = (editor: Editor, suggestion: Suggestion) =>
  findBlock(editor.state, suggestion.anchorBlockId) !== null;

/**
 * Applies a suggestion as an ordinary, undoable edit. A rewrite keeps the block's id, so existing
 * citations of it stay valid; an addition is a new paragraph and gets a new id. False if the
 * anchor has been deleted since.
 */
export const applySuggestion = (editor: Editor, suggestion: Suggestion): boolean => {
  const anchor = findBlock(editor.state, suggestion.anchorBlockId);
  if (!anchor) return false;
  const { schema, tr } = editor.state;
  const text = schema.text(suggestion.text);
  if (suggestion.kind === "replace") {
    tr.replaceWith(anchor.pos + 1, anchor.pos + anchor.node.nodeSize - 1, text);
  } else {
    const paragraph = schema.nodes.paragraph;
    if (!paragraph) return false;
    tr.insert(anchor.pos + anchor.node.nodeSize, paragraph.create(null, text));
  }
  editor.view.dispatch(tr);
  return true;
};
