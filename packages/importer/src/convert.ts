import type { TipTapNode } from "@policy-copilot/core";
import type { Numbering } from "./numbering.ts";
import type { MarkName, Styles } from "./styles.ts";
import { child, childrenNamed, onOff, val, type XNode } from "./xml.ts";

export const WARNINGS = {
  images: "Images, drawings and embedded objects were left out.",
  fields: "Fields (page numbers, dates, cross-references) were imported as their displayed text.",
  tracked: "Tracked changes were imported as accepted: insertions kept, deletions left out.",
  comments: "Comments were left out.",
  notes: "Footnotes and endnotes were left out.",
  equations: "Equations were left out.",
  headersFooters: "Headers and footers were left out.",
  verticalMerge: "Vertically merged table cells are not supported; they were imported unmerged.",
} as const;

export type Context = {
  styles: Styles;
  numbering: Numbering;
  warn: (warning: string) => void;
  title: string | null;
};

type ListInfo = { listId: string; ilvl: number; ordered: boolean; start: number; format: string };
type Item = { node: TipTapNode; list?: ListInfo };

const ORDERED_LIST_TYPES: Record<string, string> = {
  lowerLetter: "a",
  upperLetter: "A",
  lowerRoman: "i",
  upperRoman: "I",
};

const sameMarks = (a: TipTapNode, b: TipTapNode) =>
  (a.marks ?? []).map((m) => m.type).join() === (b.marks ?? []).map((m) => m.type).join();

/** Reads a paragraph's runs into inline nodes, split into segments at hard page breaks. */
const readInlines = (paragraph: XNode, ctx: Context): TipTapNode[][] => {
  let segment: TipTapNode[] = [];
  const segments = [segment];
  const pageBreak = () => {
    segment = [];
    segments.push(segment);
  };
  // One entry per open complex field: false until its displayed result begins.
  const fields: boolean[] = [];
  const visible = () => fields.every(Boolean);

  const push = (node: TipTapNode) => {
    const last = segment.at(-1);
    if (node.type === "text" && last?.type === "text" && sameMarks(last, node)) {
      last.text = (last.text ?? "") + (node.text ?? "");
    } else {
      segment.push(node);
    }
  };

  const pushText = (text: string, marks: MarkName[]) => {
    if (!text || !visible()) return;
    push({ type: "text", text, ...(marks.length && { marks: marks.map((type) => ({ type })) }) });
  };

  const readRun = (run: XNode) => {
    const marks = ctx.styles.runMarks(child(run, "w:rPr"));
    for (const c of run.children) {
      switch (c.name) {
        case "w:t":
          pushText(c.text, marks);
          break;
        case "w:tab":
          pushText("\t", marks);
          break;
        case "w:noBreakHyphen":
          pushText("‑", marks);
          break;
        case "w:br":
          if (c.attrs["w:type"] === "page") pageBreak();
          else if (c.attrs["w:type"] !== "column" && visible()) push({ type: "hardBreak" });
          break;
        case "w:cr":
          if (visible()) push({ type: "hardBreak" });
          break;
        case "w:fldChar": {
          const type = c.attrs["w:fldCharType"];
          if (type === "begin") {
            ctx.warn(WARNINGS.fields);
            fields.push(false);
          } else if (type === "separate" && fields.length) fields[fields.length - 1] = true;
          else if (type === "end") fields.pop();
          break;
        }
        case "w:drawing":
        case "w:pict":
        case "w:object":
          ctx.warn(WARNINGS.images);
          break;
        case "w:commentReference":
          ctx.warn(WARNINGS.comments);
          break;
        case "w:footnoteReference":
        case "w:endnoteReference":
          ctx.warn(WARNINGS.notes);
          break;
      }
    }
  };

  const walk = (nodes: XNode[]) => {
    for (const n of nodes) {
      switch (n.name) {
        case "w:r":
          readRun(n);
          break;
        case "w:hyperlink":
        case "w:smartTag":
        case "w:customXml":
        case "w:bdo":
        case "w:dir":
          walk(n.children);
          break;
        case "w:sdt":
          walk(child(n, "w:sdtContent")?.children ?? []);
          break;
        case "w:fldSimple":
          ctx.warn(WARNINGS.fields);
          walk(n.children);
          break;
        case "w:ins":
        case "w:moveTo":
          ctx.warn(WARNINGS.tracked);
          walk(n.children);
          break;
        case "w:del":
        case "w:moveFrom":
          ctx.warn(WARNINGS.tracked);
          break;
        case "w:commentRangeStart":
          ctx.warn(WARNINGS.comments);
          break;
        case "m:oMath":
        case "m:oMathPara":
          ctx.warn(WARNINGS.equations);
          break;
      }
    }
  };

  walk(paragraph.children);
  return segments;
};

const plainText = (nodes: TipTapNode[]) => nodes.map((n) => n.text ?? "").join("");

const readParagraph = (p: XNode, ctx: Context): Item[] => {
  const props = ctx.styles.paragraphProps(child(p, "w:pPr"));
  const segments = readInlines(p, ctx);

  let list: ListInfo | undefined;
  if (props.numPr) {
    const position = ctx.numbering.next(props.numPr.numId, props.numPr.ilvl);
    if (position && position.level.format !== "none") {
      if (props.headingLevel !== null) {
        // A numbered heading stays a heading; its number becomes part of its text.
        const label = ctx.numbering.label(props.numPr.numId, position);
        if (label) segments[0]?.unshift({ type: "text", text: `${label} ` });
      } else {
        list = {
          listId: position.listId,
          ilvl: props.numPr.ilvl,
          ordered: position.level.format !== "bullet",
          start: position.counts.at(-1) ?? 1,
          format: position.level.format,
        };
      }
    }
  }

  if (props.isTitle && ctx.title === null) ctx.title = plainText(segments.flat()).trim() || null;

  const block = (content: TipTapNode[]): TipTapNode => ({
    type: props.headingLevel === null ? "paragraph" : "heading",
    attrs: {
      ...(props.headingLevel !== null && { level: props.headingLevel }),
      keepNext: props.keepNext,
      keepLines: props.keepLines,
      widowControl: props.widowControl,
    },
    ...(content.length && { content }),
  });

  const items: Item[] = props.pageBreakBefore ? [{ node: { type: "pageBreak" } }] : [];
  segments.forEach((segment, i) => {
    if (i > 0) items.push({ node: { type: "pageBreak" } });
    if (segment.length || segments.length === 1) {
      items.push({ node: block(segment), ...(list && i === 0 && { list }) });
    }
  });
  return items;
};

const readTable = (tbl: XNode, ctx: Context): TipTapNode => ({
  type: "table",
  content: childrenNamed(tbl, "w:tr").map((tr) => {
    const header = onOff(child(child(tr, "w:trPr"), "w:tblHeader")) ?? false;
    return {
      type: "tableRow",
      content: childrenNamed(tr, "w:tc").map((tc) => {
        const tcPr = child(tc, "w:tcPr");
        if (child(tcPr, "w:vMerge")) ctx.warn(WARNINGS.verticalMerge);
        const colspan = Number(val(child(tcPr, "w:gridSpan")) ?? 1);
        const content = readBlocks(tc.children, ctx).filter((n) => n.type !== "pageBreak");
        return {
          type: header ? "tableHeader" : "tableCell",
          ...(colspan > 1 && { attrs: { colspan } }),
          content: content.length ? content : [{ type: "paragraph" }],
        };
      }),
    };
  }),
});

/** Nests consecutive list paragraphs into lists by level. Any other block ends the lists. */
const groupLists = (items: Item[]): TipTapNode[] => {
  const out: TipTapNode[] = [];
  // The lists currently open, outermost first, with each one's items and its last item's content.
  const open: { info: ListInfo; items: TipTapNode[]; lastItem: TipTapNode[] }[] = [];

  for (const { node, list } of items) {
    if (!list) {
      open.length = 0;
      out.push(node);
      continue;
    }
    while ((open.at(-1)?.info.ilvl ?? -1) > list.ilvl) open.pop();
    const itemContent = [node];
    const item: TipTapNode = { type: "listItem", content: itemContent };

    const top = open.at(-1);
    if (top && top.info.ilvl === list.ilvl) {
      if (top.info.listId === list.listId && top.info.ordered === list.ordered) {
        top.items.push(item);
        top.lastItem = itemContent;
        continue;
      }
      open.pop();
    }

    const listItems = [item];
    const listNode: TipTapNode = list.ordered
      ? {
          type: "orderedList",
          attrs: { start: list.start, type: ORDERED_LIST_TYPES[list.format] ?? "1" },
          content: listItems,
        }
      : { type: "bulletList", content: listItems };

    (open.at(-1)?.lastItem ?? out).push(listNode);
    open.push({ info: list, items: listItems, lastItem: itemContent });
  }
  return out;
};

export const readBlocks = (nodes: XNode[], ctx: Context): TipTapNode[] => {
  const items = nodes.flatMap((n): Item[] => {
    switch (n.name) {
      case "w:p":
        return readParagraph(n, ctx);
      case "w:tbl":
        return [{ node: readTable(n, ctx) }];
      case "w:sdt":
        return readBlocks(child(n, "w:sdtContent")?.children ?? [], ctx).map((node) => ({ node }));
      default:
        return [];
    }
  });
  return groupLists(items);
};
