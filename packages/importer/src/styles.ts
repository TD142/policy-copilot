import { child, onOff, val, type XNode } from "./xml.ts";

type Style = { id: string; name: string; basedOn?: string; pPr?: XNode; rPr?: XNode };

export type ParagraphProps = {
  headingLevel: number | null;
  isTitle: boolean;
  keepNext: boolean;
  keepLines: boolean;
  widowControl: boolean;
  pageBreakBefore: boolean;
  numPr: { numId: string; ilvl: number } | null;
};

export type MarkName = "bold" | "italic" | "underline";

export type Styles = {
  paragraphProps: (pPr: XNode | undefined) => ParagraphProps;
  runMarks: (rPr: XNode | undefined) => MarkName[];
};

/** Reads styles.xml. Properties resolve as Word does: defaults, then the style's `basedOn`
 *  chain from its root down, then the paragraph's or run's own formatting. */
export const readStyles = (stylesXml: XNode | null): Styles => {
  const styles = new Map<string, Style>();
  let defaultParagraphStyle: string | undefined;

  for (const s of stylesXml?.children.filter((c) => c.name === "w:style") ?? []) {
    const id = s.attrs["w:styleId"];
    if (!id) continue;
    const basedOn = val(child(s, "w:basedOn"));
    styles.set(id, {
      id,
      name: val(child(s, "w:name")) ?? id,
      ...(basedOn && { basedOn }),
      ...(child(s, "w:pPr") && { pPr: child(s, "w:pPr") }),
      ...(child(s, "w:rPr") && { rPr: child(s, "w:rPr") }),
    });
    if (
      s.attrs["w:type"] === "paragraph" &&
      ["1", "true", "on"].includes(s.attrs["w:default"] ?? "")
    ) {
      defaultParagraphStyle = id;
    }
  }

  const docDefaults = child(stylesXml ?? undefined, "w:docDefaults");
  const defaultPPr = child(child(docDefaults, "w:pPrDefault"), "w:pPr");

  /** The style and its ancestors, nearest first. */
  const chainOf = (id: string | undefined): Style[] => {
    const chain: Style[] = [];
    for (let s = id ? styles.get(id) : undefined; s && !chain.includes(s);) {
      chain.push(s);
      s = s.basedOn ? styles.get(s.basedOn) : undefined;
    }
    return chain;
  };

  const lastDefined = <T>(layers: (XNode | undefined)[], read: (layer: XNode) => T | undefined) =>
    layers.reduce<T | undefined>((found, layer) => (layer && read(layer)) ?? found, undefined);

  const paragraphProps = (pPr: XNode | undefined): ParagraphProps => {
    const chain = chainOf(val(child(pPr, "w:pStyle")) ?? defaultParagraphStyle);
    const layers = [defaultPPr, ...chain.map((s) => s.pPr).reverse(), pPr];
    const flag = (name: string) => lastDefined(layers, (l) => onOff(child(l, name))) ?? false;

    const numPr = lastDefined(layers, (l) => child(l, "w:numPr"));
    const numId = val(child(numPr, "w:numId"));
    const outline = lastDefined(layers, (l) => val(child(l, "w:outlineLvl")));

    // Matched by style name, not id: ids are localised ("Kop1" in Dutch Word), names are not.
    const isTitle = chain.some((s) => /^title$/i.test(s.name));
    const named = chain
      .map((s) => /^heading ([1-9])$/i.exec(s.name)?.[1])
      .find((level) => level !== undefined);
    const headingLevel = (): number | null => {
      if (isTitle) return 1;
      if (named) return Number(named);
      if (outline !== undefined && Number(outline) < 9) return Number(outline) + 1;
      return null;
    };
    const level = headingLevel();

    return {
      headingLevel: level === null ? null : Math.min(level, 6),
      isTitle,
      keepNext: flag("w:keepNext"),
      keepLines: flag("w:keepLines"),
      widowControl: flag("w:widowControl"),
      pageBreakBefore: flag("w:pageBreakBefore"),
      numPr: numId ? { numId, ilvl: Number(val(child(numPr, "w:ilvl")) ?? 0) } : null,
    };
  };

  const runMarks = (rPr: XNode | undefined): MarkName[] => {
    const chain = chainOf(val(child(rPr, "w:rStyle")));
    const layers = [...chain.map((s) => s.rPr).reverse(), rPr];
    const marks: MarkName[] = [];
    if (lastDefined(layers, (l) => onOff(child(l, "w:b")))) marks.push("bold");
    if (lastDefined(layers, (l) => onOff(child(l, "w:i")))) marks.push("italic");
    const underline = lastDefined(layers, (l) => child(l, "w:u"));
    if (underline && val(underline) !== "none") marks.push("underline");
    return marks;
  };

  return { paragraphProps, runMarks };
};
