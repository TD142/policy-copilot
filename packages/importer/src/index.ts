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

/** Numbers paragraphs and headings in order, and records the highest id on the doc node. */
const assignBlockIds = (doc: TipTapNode): void => {
  let next = 0;
  const walk = (node: TipTapNode) => {
    if (node.type === "paragraph" || node.type === "heading") {
      node.attrs = { blockId: `b-${String(++next).padStart(3, "0")}`, ...node.attrs };
    }
    node.content?.forEach(walk);
  };
  walk(doc);
  doc.attrs = { ...doc.attrs, highestBlockId: next };
};

/** Far beyond any real policy; a small zip can expand to gigabytes. */
export const MAX_PART_BYTES = 20 * 1024 * 1024;

/** Decompresses one part as text, stopping as soon as it passes MAX_PART_BYTES. */
const inflate = (file: JSZip.JSZipObject) =>
  new Promise<string>((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const stream = file.nodeStream("nodebuffer");
    stream.on("data", (chunk: Uint8Array) => {
      size += chunk.length;
      if (size > MAX_PART_BYTES) {
        stream.pause();
        stream.removeAllListeners();
        reject(
          new ImportError(`This .docx is too large: ${file.name} expands to more than 20 MB.`),
        );
        return;
      }
      chunks.push(chunk);
    });
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });

export const importDocx = async (data: Uint8Array | ArrayBuffer): Promise<ImportResult> => {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new ImportError("This is not a .docx file: it could not be opened as a zip archive.");
  }

  const read = async (path: string) => {
    const file = zip.file(path);
    if (!file) return null;
    const xml = await inflate(file);
    try {
      return parseXml(xml);
    } catch {
      throw new ImportError(`This .docx is damaged: ${path} could not be read.`);
    }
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
