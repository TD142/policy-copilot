import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const highlightKey = new PluginKey<string | null>("citationHighlight");

/**
 * Highlights the block a citation points at. The highlight is a decoration, so it never touches
 * the document: no unsaved changes, nothing in undo history.
 */
export const CitationHighlight = Extension.create({
  name: "citationHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin<string | null>({
        key: highlightKey,
        state: {
          init: () => null,
          apply: (tr, current) => {
            const next = tr.getMeta(highlightKey) as string | null | undefined;
            return next === undefined ? current : next;
          },
        },
        props: {
          decorations: (state) => {
            const blockId = highlightKey.getState(state);
            if (!blockId) return null;
            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.attrs.blockId === blockId) {
                decorations.push(
                  Decoration.node(pos, pos + node.nodeSize, { class: "citation-highlight" }),
                );
              }
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});

export const setHighlightedBlock = (editor: Editor, blockId: string | null) => {
  editor.view.dispatch(
    editor.state.tr.setMeta(highlightKey, blockId).setMeta("addToHistory", false),
  );
};

/** Scrolls a block into view and highlights it. False if the block is no longer in the text. */
export const showBlock = (editor: Editor, blockId: string): boolean => {
  const element = editor.view.dom.querySelector(`[data-block-id="${CSS.escape(blockId)}"]`);
  if (!element) return false;
  element.scrollIntoView({ behavior: "smooth", block: "center" });
  setHighlightedBlock(editor, blockId);
  return true;
};
