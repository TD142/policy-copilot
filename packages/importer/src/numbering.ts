import { child, childrenNamed, val, type XNode } from "./xml.ts";

export type Level = { format: string; start: number; text: string };

export type ListPosition = {
  /** Identifies one list: paragraphs sharing it continue each other's numbering. */
  listId: string;
  level: Level;
  /** The current number at each level, outermost first, up to this paragraph's level. */
  counts: number[];
};

const ROMAN: [number, string][] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

const roman = (n: number): string => {
  let out = "";
  for (const [value, digits] of ROMAN) for (; n >= value; n -= value) out += digits;
  return out;
};

const letter = (n: number): string => {
  const char = String.fromCharCode(96 + ((n - 1) % 26) + 1);
  return char.repeat(Math.floor((n - 1) / 26) + 1);
};

export const formatNumber = (n: number, format: string): string => {
  switch (format) {
    case "lowerLetter":
      return letter(n);
    case "upperLetter":
      return letter(n).toUpperCase();
    case "lowerRoman":
      return roman(n);
    case "upperRoman":
      return roman(n).toUpperCase();
    case "bullet":
    case "none":
      return "";
    default:
      return String(n);
  }
};

/**
 * Reads numbering.xml and counts list paragraphs as they are met, in document order. Numbering
 * belongs to the abstract definition, so `w:num`s sharing one continue each other unless a
 * `startOverride` restarts a level.
 */
export const readNumbering = (numberingXml: XNode | null) => {
  const abstracts = new Map<string, Map<number, Level>>();
  for (const a of childrenNamed(numberingXml ?? undefined, "w:abstractNum")) {
    const levels = new Map<number, Level>();
    for (const lvl of childrenNamed(a, "w:lvl")) {
      levels.set(Number(lvl.attrs["w:ilvl"] ?? 0), {
        format: val(child(lvl, "w:numFmt")) ?? "decimal",
        start: Number(val(child(lvl, "w:start")) ?? 1),
        text: val(child(lvl, "w:lvlText")) ?? "",
      });
    }
    abstracts.set(a.attrs["w:abstractNumId"] ?? "", levels);
  }

  const nums = new Map<string, { abstractId: string; overrides: Map<number, number> }>();
  for (const n of childrenNamed(numberingXml ?? undefined, "w:num")) {
    const overrides = new Map<number, number>();
    for (const o of childrenNamed(n, "w:lvlOverride")) {
      const start = val(child(o, "w:startOverride"));
      if (start !== undefined) overrides.set(Number(o.attrs["w:ilvl"] ?? 0), Number(start));
    }
    nums.set(n.attrs["w:numId"] ?? "", {
      abstractId: val(child(n, "w:abstractNumId")) ?? "",
      overrides,
    });
  }

  const counters = new Map<string, (number | undefined)[]>();
  const overridden = new Set<string>();
  // Bumped when a startOverride restarts an abstract list, so the restart opens a new list.
  const restarts = new Map<string, number>();

  /** Counts a paragraph in list `numId` at level `ilvl`, or null if it is not a list item. */
  const next = (numId: string, ilvl: number): ListPosition | null => {
    const num = nums.get(numId);
    const levels = num && abstracts.get(num.abstractId);
    const level = levels?.get(ilvl);
    if (!num || !levels || !level) return null;

    const counts = counters.get(num.abstractId) ?? [];
    counters.set(num.abstractId, counts);
    const override = num.overrides.get(ilvl);
    if (override !== undefined && !overridden.has(`${numId}:${ilvl}`)) {
      overridden.add(`${numId}:${ilvl}`);
      counts[ilvl] = override - 1;
      restarts.set(num.abstractId, (restarts.get(num.abstractId) ?? 0) + 1);
    }
    counts[ilvl] = (counts[ilvl] ?? level.start - 1) + 1;
    counts.length = ilvl + 1;

    return {
      listId: `${num.abstractId}#${restarts.get(num.abstractId) ?? 0}`,
      level,
      counts: Array.from({ length: ilvl + 1 }, (_, i) => counts[i] ?? levels.get(i)?.start ?? 1),
    };
  };

  /** The label Word shows for a position, such as "2.1." for lvlText "%1.%2.". */
  const label = (numId: string, position: ListPosition): string => {
    const levels = abstracts.get(nums.get(numId)?.abstractId ?? "");
    return position.level.text.replace(/%(\d)/g, (_, d: string) => {
      const i = Number(d) - 1;
      return formatNumber(position.counts[i] ?? 1, levels?.get(i)?.format ?? "decimal");
    });
  };

  return { next, label };
};

export type Numbering = ReturnType<typeof readNumbering>;
