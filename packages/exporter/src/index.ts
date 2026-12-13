import type { TipTapNode } from "@policy-copilot/core";
import JSZip from "jszip";
import { STYLES_XML } from "./styles.ts";

const NS = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  rel: "http://schemas.openxmlformats.org/package/2006/relationships",
  types: "http://schemas.openxmlformats.org/package/2006/content-types",
};
const REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** XML-escapes text, dropping control characters XML cannot hold. */
const escape = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ORDERED_FORMATS: Record<string, string> = {
  a: "lowerLetter",
  A: "upperLetter",
  i: "lowerRoman",
  I: "upperRoman",
};

type List = { ordered: boolean; format: string; start: number };

type Paragraph = {
  style?: string;
  numbering?: { numId: number; ilvl: number };
  /** Indent for a list item's later paragraphs, which carry no number. */
  indentLevel?: number;
};

/**
 * Builds the .docx parts from a TipTap document: the inverse of the importer, so importing an
 * export gives back the same blocks. Each list gets its own numbering definition, so lists
 * number independently, as they do in the editor.
 */
const buildDocument = (doc: TipTapNode) => {
  const lists: List[] = [];
  const links: string[] = [];

  const linkId = (href: string) => {
    const index = links.indexOf(href);
    return `rLink${(index === -1 ? links.push(href) : index + 1).toString()}`;
  };

  const runProps = (marks: TipTapNode["marks"] = [], runStyle?: string) => {
    const props = marks.map((mark) => {
      switch (mark.type) {
        case "bold":
          return "<w:b/>";
        case "italic":
          return "<w:i/>";
        case "underline":
          return '<w:u w:val="single"/>';
        case "strike":
          return "<w:strike/>";
        case "code":
          return '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>';
        default:
          return "";
      }
    });
    // The style comes first in w:rPr.
    const all = (runStyle ? `<w:rStyle w:val="${runStyle}"/>` : "") + props.join("");
    return all ? `<w:rPr>${all}</w:rPr>` : "";
  };

  /** Text with tabs and newlines as Word's own elements. */
  const textRun = (text: string, marks: TipTapNode["marks"], runStyle?: string) => {
    const parts = text.split(/(\t|\n)/).map((part) => {
      if (part === "\t") return "<w:tab/>";
      if (part === "\n") return "<w:br/>";
      return part ? `<w:t xml:space="preserve">${escape(part)}</w:t>` : "";
    });
    return `<w:r>${runProps(marks, runStyle)}${parts.join("")}</w:r>`;
  };

  const inline = (node: TipTapNode): string => {
    if (node.type === "hardBreak") return "<w:r><w:br/></w:r>";
    if (node.type !== "text" || !node.text) return "";
    const href = node.marks?.find((m) => m.type === "link")?.attrs?.href;
    // Only web and mail links become hyperlinks; anything else stays plain text.
    if (typeof href !== "string" || !/^(https?:|mailto:)/i.test(href)) {
      return textRun(node.text, node.marks);
    }
    return `<w:hyperlink r:id="${linkId(href)}">${textRun(node.text, node.marks, "Hyperlink")}</w:hyperlink>`;
  };

  const paragraph = (node: TipTapNode, options: Paragraph = {}) => {
    const attrs = node.attrs ?? {};
    const style =
      node.type === "heading" ? `Heading${String(Number(attrs.level) || 1)}` : options.style;
    const props = [
      style && `<w:pStyle w:val="${style}"/>`,
      attrs.keepNext === true && "<w:keepNext/>",
      attrs.keepLines === true && "<w:keepLines/>",
      // Explicit either way, so Word's default doesn't decide it.
      `<w:widowControl w:val="${attrs.widowControl === false ? "0" : "1"}"/>`,
      options.numbering &&
        `<w:numPr><w:ilvl w:val="${String(options.numbering.ilvl)}"/><w:numId w:val="${String(options.numbering.numId)}"/></w:numPr>`,
      options.indentLevel !== undefined &&
        `<w:ind w:left="${String(720 * (options.indentLevel + 1))}"/>`,
    ]
      .filter(Boolean)
      .join("");
    return `<w:p><w:pPr>${props}</w:pPr>${(node.content ?? []).map(inline).join("")}</w:p>`;
  };

  const listBlocks = (list: TipTapNode, ilvl: number): string => {
    lists.push({
      ordered: list.type === "orderedList",
      format:
        list.type === "orderedList"
          ? (ORDERED_FORMATS[String(list.attrs?.type)] ?? "decimal")
          : "bullet",
      start: Number(list.attrs?.start ?? 1) || 1,
    });
    const numId = lists.length;
    return (list.content ?? [])
      .flatMap((item) =>
        (item.content ?? []).map((child, i) => {
          if (child.type === "bulletList" || child.type === "orderedList") {
            return listBlocks(child, ilvl + 1);
          }
          if (child.type !== "paragraph" && child.type !== "heading") return blocks([child]);
          return i === 0
            ? paragraph(child, { style: "ListParagraph", numbering: { numId, ilvl } })
            : paragraph(child, { style: "ListParagraph", indentLevel: ilvl });
        }),
      )
      .join("");
  };

  const cell = (node: TipTapNode) => {
    const colspan = Number(node.attrs?.colspan ?? 1);
    const inner = blocks(node.content ?? []);
    return `<w:tc><w:tcPr>${colspan > 1 ? `<w:gridSpan w:val="${String(colspan)}"/>` : ""}</w:tcPr>${inner || "<w:p/>"}</w:tc>`;
  };

  const table = (node: TipTapNode) => {
    const rows = node.content ?? [];
    const columns = Math.max(
      1,
      ...rows.map((row) =>
        (row.content ?? []).reduce((n, c) => n + (Number(c.attrs?.colspan ?? 1) || 1), 0),
      ),
    );
    const grid = '<w:gridCol w:w="2000"/>'.repeat(columns);
    const body = rows
      .map((row) => {
        const header = (row.content ?? []).some((c) => c.type === "tableHeader");
        return `<w:tr>${header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${(row.content ?? []).map(cell).join("")}</w:tr>`;
      })
      .join("");
    return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
  };

  const blocks = (nodes: readonly TipTapNode[], style?: string): string =>
    nodes
      .map((node) => {
        switch (node.type) {
          case "paragraph":
          case "heading":
            return paragraph(node, { style });
          case "bulletList":
          case "orderedList":
            return listBlocks(node, 0);
          case "table":
            return table(node);
          case "pageBreak":
            return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
          case "blockquote":
            return blocks(node.content ?? [], "Quote");
          case "codeBlock":
            return paragraph({ type: "paragraph", content: node.content }, { style: "Code" });
          case "horizontalRule":
            return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr></w:pPr></w:p>';
          default:
            return "";
        }
      })
      .join("");

  // A4 portrait, 2.5 cm margins: the page the editor lays out.
  const section =
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>';
  const body = blocks(doc.content ?? []);
  const document = `${XML_HEADER}<w:document xmlns:w="${NS.w}" xmlns:r="${NS.r}"><w:body>${body}${section}</w:body></w:document>`;
  return { document, lists, links };
};

const numberingXml = (lists: readonly List[]) => {
  const abstracts = lists.map((list, i) => {
    const levels = Array.from({ length: 9 }, (_, ilvl) => {
      const text = list.ordered ? `%${String(ilvl + 1)}.` : "•";
      return `<w:lvl w:ilvl="${String(ilvl)}"><w:start w:val="${String(list.start)}"/><w:numFmt w:val="${list.format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${String(720 * (ilvl + 1))}" w:hanging="360"/></w:pPr></w:lvl>`;
    }).join("");
    return `<w:abstractNum w:abstractNumId="${String(i)}">${levels}</w:abstractNum>`;
  });
  const nums = lists.map(
    (_, i) => `<w:num w:numId="${String(i + 1)}"><w:abstractNumId w:val="${String(i)}"/></w:num>`,
  );
  return `${XML_HEADER}<w:numbering xmlns:w="${NS.w}">${abstracts.join("")}${nums.join("")}</w:numbering>`;
};

/** A Word document for a policy's TipTap content. */
export const exportDocx = async (doc: TipTapNode): Promise<Uint8Array> => {
  const { document, lists, links } = buildDocument(doc);
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `${XML_HEADER}<Types xmlns="${NS.types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `${XML_HEADER}<Relationships xmlns="${NS.rel}"><Relationship Id="rId1" Type="${REL_TYPE}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  const linkRels = links.map(
    (href, i) =>
      `<Relationship Id="rLink${String(i + 1)}" Type="${REL_TYPE}/hyperlink" Target="${escape(href)}" TargetMode="External"/>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `${XML_HEADER}<Relationships xmlns="${NS.rel}"><Relationship Id="rId1" Type="${REL_TYPE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL_TYPE}/numbering" Target="numbering.xml"/>${linkRels.join("")}</Relationships>`,
  );
  zip.file("word/document.xml", document);
  zip.file("word/styles.xml", STYLES_XML);
  zip.file("word/numbering.xml", numberingXml(lists));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
};
