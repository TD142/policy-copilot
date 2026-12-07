import JSZip from "jszip";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

/** Builds a minimal .docx in memory from WordprocessingML fragments, for tests. */
export const makeDocx = async (parts: {
  body: string;
  styles?: string;
  numbering?: string;
}): Promise<Uint8Array> => {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document ${W}><w:body>${parts.body}</w:body></w:document>`);
  if (parts.styles) zip.file("word/styles.xml", `<w:styles ${W}>${parts.styles}</w:styles>`);
  if (parts.numbering) {
    zip.file("word/numbering.xml", `<w:numbering ${W}>${parts.numbering}</w:numbering>`);
  }
  return zip.generateAsync({ type: "uint8array" });
};

/** A paragraph with optional properties and one run per text. */
export const p = (texts: string | string[], pPr = "", rPr = "") =>
  `<w:p>${pPr && `<w:pPr>${pPr}</w:pPr>`}${[texts]
    .flat()
    .map((t) => `<w:r>${rPr && `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${t}</w:t></w:r>`)
    .join("")}</w:p>`;

export const style = (id: string, name: string, inner = "", type = "paragraph") =>
  `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${inner}</w:style>`;

export const numPr = (numId: number, ilvl = 0) =>
  `<w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr>`;
