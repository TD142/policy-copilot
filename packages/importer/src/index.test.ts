import type { TipTapNode } from "@policy-copilot/core";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { ImportError, importDocx, MAX_PART_BYTES, WARNINGS } from "./index.ts";
import { makeDocx, numPr, p, style } from "./test-docx.ts";

const importParts = async (parts: Parameters<typeof makeDocx>[0]) =>
  importDocx(await makeDocx(parts));

const content = async (parts: Parameters<typeof makeDocx>[0]): Promise<TipTapNode[]> =>
  (await importParts(parts)).content.content ?? [];

const text = (value: string, ...marks: string[]): TipTapNode => ({
  type: "text",
  text: value,
  ...(marks.length && { marks: marks.map((type) => ({ type })) }),
});

const ABSTRACT_NUMS = `
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl>
    <w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/></w:lvl>
  </w:abstractNum>`;
const NUMBERING = `${ABSTRACT_NUMS}
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="3"><w:abstractNumId w:val="0"/>
    <w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>
  <w:num w:numId="4"><w:abstractNumId w:val="2"/></w:num>`;

describe("importDocx", () => {
  describe("paragraphs and block ids", () => {
    it("gives every paragraph and heading a sequential id in document order", async () => {
      const result = await importParts({
        styles: style("Heading1", "heading 1"),
        body: p("Purpose", '<w:pStyle w:val="Heading1"/>') + p("First") + p("") + p("Second"),
      });

      const ids = (result.content.content ?? []).map((n) => n.attrs?.blockId);
      expect(ids).toEqual(["b-001", "b-002", "b-003", "b-004"]);
      expect(result.blocks).toEqual([
        { id: "b-001", type: "heading", level: 1, text: "Purpose" },
        { id: "b-002", type: "paragraph", text: "First" },
        { id: "b-004", type: "paragraph", text: "Second" },
      ]);
    });

    it("keeps an empty document editable", async () => {
      expect(await content({ body: "" })).toEqual([
        { type: "paragraph", attrs: { blockId: "b-001" } },
      ]);
    });

    it("keeps tabs, line breaks and non-breaking hyphens", async () => {
      const [para] = await content({
        body: `<w:p><w:r><w:t>a</w:t><w:tab/><w:t>b</w:t><w:br/><w:t>c</w:t><w:noBreakHyphen/><w:t>d</w:t></w:r></w:p>`,
      });
      expect(para?.content).toEqual([text("a\tb"), { type: "hardBreak" }, text("c‑d")]);
    });

    it("decodes XML entities", async () => {
      const [para] = await content({ body: p("Terms &amp; conditions &lt;draft&gt;") });
      expect(para?.content).toEqual([text("Terms & conditions <draft>")]);
    });
  });

  describe("headings", () => {
    const styles = [
      style("Title", "Title"),
      style("Heading2", "heading 2", '<w:basedOn w:val="Normal"/>'),
      style("PolicySection", "Policy Section", '<w:basedOn w:val="Heading2"/>'),
      style("Kop3", "heading 3"),
      style("Outline", "Outline Para", '<w:pPr><w:outlineLvl w:val="3"/></w:pPr>'),
    ].join("");

    it("detects headings by style name, through basedOn chains and outline levels", async () => {
      const result = await importParts({
        styles,
        body: [
          p("Policy", '<w:pStyle w:val="Title"/>'),
          p("Section", '<w:pStyle w:val="PolicySection"/>'),
          p("Localised", '<w:pStyle w:val="Kop3"/>'),
          p("Outlined", '<w:pStyle w:val="Outline"/>'),
          p("Body"),
        ].join(""),
      });

      expect(result.blocks.map((b) => [b.type, b.level])).toEqual([
        ["heading", 1],
        ["heading", 2],
        ["heading", 3],
        ["heading", 4],
        ["paragraph", undefined],
      ]);
      expect(result.title).toBe("Policy");
    });

    it("falls back to the first heading for the title, or null", async () => {
      const withHeading = await importParts({
        styles,
        body: p("Intro") + p("Section", '<w:pStyle w:val="Heading2"/>'),
      });
      expect(withHeading.title).toBe("Section");
      expect((await importParts({ body: p("Intro") })).title).toBeNull();
    });

    it("tolerates a basedOn cycle", async () => {
      const result = await importParts({
        styles:
          style("A", "A", '<w:basedOn w:val="B"/>') + style("B", "B", '<w:basedOn w:val="A"/>'),
        body: p("Text", '<w:pStyle w:val="A"/>'),
      });
      expect(result.blocks).toEqual([{ id: "b-001", type: "paragraph", text: "Text" }]);
    });
  });

  describe("run formatting", () => {
    it("reads bold, italic and underline, and merges neighbouring runs with the same marks", async () => {
      const [para] = await content({
        body: `<w:p>
          <w:r><w:rPr><w:b/></w:rPr><w:t>bo</w:t></w:r>
          <w:r><w:rPr><w:b/></w:rPr><w:t>ld</w:t></w:r>
          <w:r><w:t xml:space="preserve"> and </w:t></w:r>
          <w:r><w:rPr><w:i/><w:u w:val="single"/></w:rPr><w:t>both</w:t></w:r>
        </w:p>`,
      });
      expect(para?.content).toEqual([
        text("bold", "bold"),
        text(" and "),
        text("both", "italic", "underline"),
      ]);
    });

    it("treats w:val false and underline none as off", async () => {
      const [para] = await content({
        body: `<w:p><w:r><w:rPr><w:b w:val="0"/><w:i w:val="false"/><w:u w:val="none"/></w:rPr><w:t>plain</w:t></w:r></w:p>`,
      });
      expect(para?.content).toEqual([text("plain")]);
    });

    it("applies character styles, with direct formatting winning", async () => {
      const [para] = await content({
        styles:
          style("Strong", "Strong", "<w:rPr><w:b/></w:rPr>", "character") +
          style("Emph", "Emph", '<w:basedOn w:val="Strong"/><w:rPr><w:i/></w:rPr>', "character"),
        body: `<w:p>
          <w:r><w:rPr><w:rStyle w:val="Emph"/></w:rPr><w:t>styled</w:t></w:r>
          <w:r><w:rPr><w:rStyle w:val="Emph"/><w:b w:val="0"/></w:rPr><w:t>overridden</w:t></w:r>
        </w:p>`,
      });
      expect(para?.content).toEqual([
        text("styled", "bold", "italic"),
        text("overridden", "italic"),
      ]);
    });
  });

  describe("lists", () => {
    it("builds bullet and numbered lists, nested by level", async () => {
      const nodes = await content({
        numbering: NUMBERING,
        body: [
          p("One", numPr(1)),
          p("One a", numPr(1, 1)),
          p("One b", numPr(1, 1)),
          p("Two", numPr(1)),
          p("Bullet", numPr(2)),
        ].join(""),
      });

      expect(nodes).toMatchObject([
        {
          type: "orderedList",
          attrs: { start: 1, type: "1" },
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [text("One")] },
                {
                  type: "orderedList",
                  attrs: { start: 1, type: "a" },
                  content: [
                    { type: "listItem", content: [{ content: [text("One a")] }] },
                    { type: "listItem", content: [{ content: [text("One b")] }] },
                  ],
                },
              ],
            },
            { type: "listItem", content: [{ content: [text("Two")] }] },
          ],
        },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [{ content: [text("Bullet")] }] }],
        },
      ]);
    });

    it("indexes list paragraphs as list items", async () => {
      const result = await importParts({ numbering: NUMBERING, body: p("Item", numPr(2)) });
      expect(result.blocks).toEqual([{ id: "b-001", type: "listItem", text: "Item" }]);
    });

    it("continues numbering after an interruption, and restarts on a startOverride", async () => {
      const nodes = await content({
        numbering: NUMBERING,
        body: [
          p("1", numPr(1)),
          p("2", numPr(1)),
          p("Between"),
          p("3", numPr(1)),
          p("restart", numPr(3)),
        ].join(""),
      });
      expect(nodes.map((n) => [n.type, n.attrs?.start])).toEqual([
        ["orderedList", 1],
        ["paragraph", undefined],
        ["orderedList", 3],
        ["orderedList", 1],
      ]);
    });

    it("restarts a nested level after its parent level moves on", async () => {
      const nodes = await content({
        numbering: NUMBERING,
        body: [
          p("1", numPr(1)),
          p("a", numPr(1, 1)),
          p("2", numPr(1)),
          p("a again", numPr(1, 1)),
        ].join(""),
      });
      const nested = (nodes[0]?.content ?? []).map((item) => item.content?.[1]?.attrs?.start);
      expect(nested).toEqual([1, 1]);
    });

    it("takes numbering from the paragraph style", async () => {
      const result = await importParts({
        numbering: NUMBERING,
        styles: style("ListBullet", "List Bullet", `<w:pPr>${numPr(2)}</w:pPr>`),
        body: p("Styled item", '<w:pStyle w:val="ListBullet"/>'),
      });
      expect(result.content.content?.[0]?.type).toBe("bulletList");
    });

    it("treats numId 0 and unknown lists as plain paragraphs", async () => {
      const nodes = await content({
        numbering: NUMBERING,
        body: p("a", numPr(0)) + p("b", numPr(99)),
      });
      expect(nodes.map((n) => n.type)).toEqual(["paragraph", "paragraph"]);
    });

    it("keeps numbered headings as headings, with Word's label in their text", async () => {
      const result = await importParts({
        numbering: NUMBERING,
        styles: style("Heading1", "heading 1") + style("Heading2", "heading 2"),
        body: [
          p("Purpose", `<w:pStyle w:val="Heading1"/>${numPr(4)}`),
          p("Scope", `<w:pStyle w:val="Heading1"/>${numPr(4)}`),
          p("Staff", `<w:pStyle w:val="Heading2"/>${numPr(4, 1)}`),
        ].join(""),
      });
      expect(result.blocks.map((b) => b.text)).toEqual(["1. Purpose", "2. Scope", "2.1 Staff"]);
    });
  });

  describe("tables", () => {
    const cell = (inner: string, tcPr = "") =>
      `<w:tc>${tcPr && `<w:tcPr>${tcPr}</w:tcPr>`}${inner}</w:tc>`;

    it("reads rows and cells, header rows and column spans", async () => {
      const nodes = await content({
        body: `<w:tbl>
          <w:tr><w:trPr><w:tblHeader/></w:trPr>${cell(p("Name"))}${cell(p("Role"))}</w:tr>
          <w:tr>${cell(p("Both columns"), '<w:gridSpan w:val="2"/>')}</w:tr>
          <w:tr>${cell("")}${cell(p("x"))}</w:tr>
        </w:tbl>`,
      });

      expect(nodes).toMatchObject([
        {
          type: "table",
          content: [
            {
              content: [
                { type: "tableHeader", content: [{ content: [text("Name")] }] },
                { type: "tableHeader", content: [{ content: [text("Role")] }] },
              ],
            },
            { content: [{ type: "tableCell", attrs: { colspan: 2 } }] },
            {
              content: [
                { type: "tableCell", content: [{ type: "paragraph" }] },
                { type: "tableCell" },
              ],
            },
          ],
        },
      ]);
    });

    it("warns about vertically merged cells", async () => {
      const result = await importParts({
        body: `<w:tbl><w:tr>${cell(p("a"), '<w:vMerge w:val="restart"/>')}</w:tr><w:tr>${cell(p(""), "<w:vMerge/>")}</w:tr></w:tbl>`,
      });
      expect(result.warnings).toEqual([WARNINGS.verticalMerge]);
    });
  });

  describe("pagination properties", () => {
    it("resolves keepNext, keepLines and widowControl through defaults, styles and direct formatting", async () => {
      const nodes = await content({
        styles:
          "<w:docDefaults><w:pPrDefault><w:pPr><w:widowControl/></w:pPr></w:pPrDefault></w:docDefaults>" +
          style("Heading1", "heading 1", "<w:pPr><w:keepNext/><w:keepLines/></w:pPr>"),
        body:
          p("Heading", '<w:pStyle w:val="Heading1"/>') +
          p(
            "Overridden",
            '<w:pStyle w:val="Heading1"/><w:keepLines w:val="0"/><w:widowControl w:val="0"/>',
          ) +
          p("Body"),
      });
      expect(
        nodes.map((n) => [n.attrs?.keepNext, n.attrs?.keepLines, n.attrs?.widowControl]),
      ).toEqual([
        [true, true, true],
        [true, false, false],
        [false, false, true],
      ]);
    });

    it("splits a paragraph at a hard page break, dropping empty halves", async () => {
      const nodes = await content({
        body:
          `<w:p><w:r><w:t>before</w:t><w:br w:type="page"/><w:t>after</w:t></w:r></w:p>` +
          `<w:p><w:r><w:br w:type="page"/><w:t>Appendix</w:t></w:r></w:p>`,
      });
      expect(nodes.map((n) => n.content?.[0]?.text ?? n.type)).toEqual([
        "before",
        "pageBreak",
        "after",
        "pageBreak",
        "Appendix",
      ]);
    });

    it("turns pageBreakBefore into a page break node", async () => {
      const nodes = await content({ body: p("One") + p("Two", "<w:pageBreakBefore/>") });
      expect(nodes.map((n) => n.type)).toEqual(["paragraph", "pageBreak", "paragraph"]);
    });
  });

  describe("unsupported content", () => {
    it("shows a field's displayed result, not its instruction", async () => {
      const result = await importParts({
        body: `<w:p>
          <w:r><w:t xml:space="preserve">Page </w:t></w:r>
          <w:r><w:fldChar w:fldCharType="begin"/></w:r>
          <w:r><w:instrText> PAGE </w:instrText></w:r>
          <w:r><w:fldChar w:fldCharType="separate"/></w:r>
          <w:r><w:t>3</w:t></w:r>
          <w:r><w:fldChar w:fldCharType="end"/></w:r>
        </w:p>`,
      });
      expect(result.blocks[0]?.text).toBe("Page 3");
      expect(result.warnings).toEqual([WARNINGS.fields]);
    });

    it("accepts tracked changes: keeps insertions, drops deletions", async () => {
      const result = await importParts({
        body: `<w:p>
          <w:r><w:t xml:space="preserve">Keep </w:t></w:r>
          <w:ins><w:r><w:t>new</w:t></w:r></w:ins>
          <w:del><w:r><w:delText>old</w:delText></w:r></w:del>
        </w:p>`,
      });
      expect(result.blocks[0]?.text).toBe("Keep new");
      expect(result.warnings).toEqual([WARNINGS.tracked]);
    });

    it("warns once per kind for images, comments, notes and headers, without failing", async () => {
      const result = await importParts({
        body: `<w:p>
          <w:commentRangeStart w:id="1"/>
          <w:r><w:t>Text</w:t><w:drawing/></w:r>
          <w:r><w:drawing/></w:r>
          <w:r><w:footnoteReference w:id="1"/></w:r>
        </w:p>
        <w:sectPr><w:headerReference w:type="default"/></w:sectPr>`,
      });
      expect(result.blocks[0]?.text).toBe("Text");
      expect(result.warnings.sort()).toEqual(
        [WARNINGS.comments, WARNINGS.images, WARNINGS.notes, WARNINGS.headersFooters].sort(),
      );
    });

    it("reads content inside content controls and hyperlinks", async () => {
      const result = await importParts({
        body: `<w:sdt><w:sdtContent>
          <w:p><w:hyperlink><w:r><w:t>linked</w:t></w:r></w:hyperlink></w:p>
        </w:sdtContent></w:sdt>`,
      });
      expect(result.blocks[0]?.text).toBe("linked");
    });
  });

  describe("invalid files", () => {
    it("rejects a file that is not a zip", async () => {
      await expect(importDocx(new TextEncoder().encode("hello"))).rejects.toThrow(ImportError);
    });

    it("rejects a part that expands past the size limit without inflating all of it", async () => {
      const zip = new JSZip();
      // About 30 MB of text that compresses to a few tens of kilobytes.
      zip.file("word/document.xml", "<w:document>" + "a".repeat(MAX_PART_BYTES + 10_000_000));
      const bomb = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
      expect(bomb.length).toBeLessThan(200_000);
      await expect(importDocx(bomb)).rejects.toThrow(/too large/);
    });

    it("rejects a damaged part as an import error, not a crash", async () => {
      const zip = new JSZip();
      zip.file("word/document.xml", "");
      await expect(importDocx(await zip.generateAsync({ type: "uint8array" }))).rejects.toThrow(
        /damaged/,
      );
    });

    it("rejects a zip without a Word document", async () => {
      const zip = new JSZip();
      zip.file("readme.txt", "hi");
      await expect(importDocx(await zip.generateAsync({ type: "uint8array" }))).rejects.toThrow(
        ImportError,
      );
    });
  });
});
