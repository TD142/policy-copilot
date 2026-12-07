import { deriveBlocks, type Block, type TipTapNode } from "@policy-copilot/core";
import JSZip from "jszip";
import { readBlocks, WARNINGS, type Context } from "./convert.ts";
import { readNumbering } from "./numbering.ts";
import { readStyles } from "./styles.ts";
import { child, parseXml } from "./xml.ts";

export { WARNINGS } from "./convert.ts";

export type ImportResult = {
  /** Text of the first Title-styled paragraph, or else of the first heading. */
  title: string | null;
  content: TipTapNode;
  blocks: Block[];
  warnings: string[];
};

export class ImportError extends Error {
  override name = "ImportError";
}

const assignBlockIds = (doc: TipTapNode): void => {
  let next = 0;
  const walk = (node: TipTapNode) => {
    if (node.type === "paragraph" || node.type === "heading") {
      node.attrs = { blockId: `b-${String(++next).padStart(3, "0")}`, ...node.attrs };
    }
    node.content?.forEach(walk);
  };
  walk(doc);
};

export const importDocx = async (data: Uint8Array | ArrayBuffer): Promise<ImportResult> => {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new ImportError("This is not a .docx file: it could not be opened as a zip archive.");
  }

  const read = async (path: string) => {
    const file = zip.file(path);
    return file ? parseXml(await file.async("string")) : null;
  };

  const document = await read("word/document.xml");
  const body = child(document ?? undefined, "w:body");
  if (!body) throw new ImportError("This is not a .docx file: it has no Word document body.");

  const warnings = new Set<string>();
  const ctx: Context = {
    styles: readStyles(await read("word/styles.xml")),
    numbering: readNumbering(await read("word/numbering.xml")),
    warn: (warning) => warnings.add(warning),
    title: null,
  };

  const sectPrs = [
    child(body, "w:sectPr"),
    ...body.children.map((c) => child(child(c, "w:pPr"), "w:sectPr")),
  ];
  if (
    sectPrs.some((s) =>
      s?.children.some((c) => c.name === "w:headerReference" || c.name === "w:footerReference"),
    )
  ) {
    ctx.warn(WARNINGS.headersFooters);
  }

  const blocks = readBlocks(body.children, ctx);
  const content: TipTapNode = {
    type: "doc",
    content: blocks.length ? blocks : [{ type: "paragraph" }],
  };
  assignBlockIds(content);

  const index = deriveBlocks(content);
  return {
    title: ctx.title ?? index.find((b) => b.type === "heading")?.text ?? null,
    content,
    blocks: index,
    warnings: [...warnings],
  };
};
