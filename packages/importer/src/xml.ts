import { XMLParser } from "fast-xml-parser";

/** An element with its attributes, child elements in order, and its own text. */
export type XNode = {
  name: string;
  attrs: Record<string, string>;
  children: XNode[];
  text: string;
};

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "",
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
});

type RawEntry = Record<string, unknown>;

const toNodes = (entries: RawEntry[]): XNode[] =>
  entries.flatMap((entry) => {
    const name = Object.keys(entry).find((key) => key !== ":@");
    if (!name || name === "#text" || name.startsWith("?")) return [];
    const body = entry[name] as RawEntry[];
    return [
      {
        name,
        attrs: (entry[":@"] ?? {}) as Record<string, string>,
        children: toNodes(body),
        text: body.map((c) => ("#text" in c ? String(c["#text"]) : "")).join(""),
      },
    ];
  });

export const parseXml = (xml: string): XNode => {
  const [root] = toNodes(parser.parse(xml) as RawEntry[]);
  if (!root) throw new Error("XML has no root element");
  return root;
};

export const child = (node: XNode | undefined, name: string): XNode | undefined =>
  node?.children.find((c) => c.name === name);

export const childrenNamed = (node: XNode | undefined, name: string): XNode[] =>
  node?.children.filter((c) => c.name === name) ?? [];

export const val = (node: XNode | undefined): string | undefined => node?.attrs["w:val"];

/** An OOXML on/off property: present means on unless its value says otherwise. */
export const onOff = (node: XNode | undefined): boolean | undefined => {
  if (!node) return undefined;
  const value = val(node);
  return value === undefined || !["0", "false", "off"].includes(value);
};
