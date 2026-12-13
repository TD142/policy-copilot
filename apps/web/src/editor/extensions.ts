import { BLOCK_ID_PATTERN } from "@policy-copilot/core";
import { Extension, Node, type Attributes, type Extensions } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { TableKit } from "@tiptap/extension-table";
import { OrderedList } from "@tiptap/extension-list";
import StarterKit from "@tiptap/starter-kit";
import { CitationHighlight } from "./citations.ts";
import { Suggestions } from "./suggestions.ts";

const BLOCK_TYPES = ["paragraph", "heading"];

const blockNumber = (id: unknown): number =>
  typeof id === "string" && BLOCK_ID_PATTERN.test(id) ? Number(id.slice(2)) : 0;

export const formatBlockId = (n: number) => `b-${String(n).padStart(3, "0")}`;

/**
 * Keeps a stable, unique `blockId` on every paragraph and heading. Imported ids are kept as they
 * are, so citations stay valid. A new block, or the second half of a split one (which inherits
 * its parent's attributes), gets the next unused number.
 *
 * Numbers are never reused: the document records the highest id it has ever had
 * (`highestBlockId` on the doc node), so a deleted block's id can't come back on new text that
 * an old analysis would then appear to cite.
 */
export const BlockId = Extension.create({
  name: "blockId",

  addGlobalAttributes() {
    return [
      {
        types: BLOCK_TYPES,
        attributes: {
          blockId: {
            default: null,
            keepOnSplit: true,
            parseHTML: (el) => el.getAttribute("data-block-id"),
            renderHTML: (attrs) => (attrs.blockId ? { "data-block-id": attrs.blockId } : {}),
          },
        },
      },
      { types: ["doc"], attributes: { highestBlockId: { default: 0, rendered: false } } },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("blockId"),
        appendTransaction: (transactions, old, state) => {
          if (!transactions.some((tr) => tr.docChanged)) return null;

          // Includes the document before this change, so an id deleted just now still counts.
          let highest = Math.max(
            Number(state.doc.attrs.highestBlockId) || 0,
            Number(old.doc.attrs.highestBlockId) || 0,
          );
          for (const doc of [old.doc, state.doc]) {
            doc.descendants((node) => {
              highest = Math.max(highest, blockNumber(node.attrs.blockId));
            });
          }

          // Blocks sharing an id, in document order. A valid id stays with the first holder that
          // has text: pressing Enter at the start of a paragraph leaves the original attributes on
          // the empty line above, but the text (and its citations) moved down.
          const holders = new Map<string, { pos: number; node: PmNode }[]>();
          const needIds: number[] = [];
          state.doc.descendants((node: PmNode, pos) => {
            if (!BLOCK_TYPES.includes(node.type.name)) return;
            const id = node.attrs.blockId as unknown;
            if (!blockNumber(id)) needIds.push(pos);
            else holders.set(id as string, [...(holders.get(id as string) ?? []), { pos, node }]);
          });
          for (const group of holders.values()) {
            if (group.length < 2) continue;
            const keeper = group.find((h) => h.node.textContent.length > 0) ?? group[0];
            for (const h of group) if (h !== keeper) needIds.push(h.pos);
          }
          const tr = state.tr;
          needIds.sort((a, b) => a - b);
          for (const pos of needIds) tr.setNodeAttribute(pos, "blockId", formatBlockId(++highest));
          if (highest !== state.doc.attrs.highestBlockId)
            tr.setDocAttribute("highestBlockId", highest);
          return tr.steps.length ? tr : null;
        },
      }),
    ];
  },
});

/** Word's pagination properties, kept from import so pagination (and export) can honour them. */
export const WordParagraphProps = Extension.create({
  name: "wordParagraphProps",

  addGlobalAttributes() {
    const flag = (name: string) => ({
      default: false,
      parseHTML: (el: HTMLElement) => el.hasAttribute(`data-${name}`),
      renderHTML: (attrs: Record<string, unknown>) =>
        attrs[camel(name)] ? { [`data-${name}`]: "" } : {},
    });
    return [
      {
        types: BLOCK_TYPES,
        attributes: {
          keepNext: flag("keep-next"),
          keepLines: flag("keep-lines"),
          widowControl: flag("widow-control"),
        },
      },
    ];
  },
});

const camel = (kebab: string) => kebab.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

/** A hard page break. Shown as a divider until pagination lays out real pages. */
export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "", class: "page-break" }],
});

const LIST_STYLES: Record<string, string> = {
  a: "lower-alpha",
  A: "upper-alpha",
  i: "lower-roman",
  I: "upper-roman",
};

/** Renders Word's numbering format inline as well as `type`: CSS matches `<ol type>`
 *  case-insensitively, so a stylesheet cannot tell "a" from "A". Parsing is unchanged. */
const WordOrderedList = OrderedList.extend({
  addAttributes() {
    const parent: Attributes = this.parent?.() ?? {};
    return {
      ...parent,
      type: {
        ...parent.type,
        renderHTML: ({ type }: Record<string, unknown>) => {
          if (typeof type !== "string") return {};
          const listStyle = LIST_STYLES[type];
          return listStyle ? { type, style: `list-style-type: ${listStyle}` } : { type };
        },
      },
    };
  },
});

export const editorExtensions: Extensions = [
  StarterKit.configure({ link: { openOnClick: false }, orderedList: false }),
  WordOrderedList,
  TableKit.configure({ table: { resizable: false } }),
  BlockId,
  WordParagraphProps,
  PageBreak,
  CitationHighlight,
  Suggestions,
];
