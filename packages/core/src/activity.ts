import { z } from "zod";
import type { Analysis } from "./schemas.ts";
import type { DocumentSummary } from "./api.ts";

const base = { documentId: z.string(), title: z.string(), at: z.iso.datetime() };

export const ActivityItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("imported"), ...base }),
  z.object({ kind: z.literal("edited"), ...base }),
  z.object({
    kind: z.literal("analysed"),
    ...base,
    covered: z.number().int(),
    partial: z.number().int(),
    gaps: z.number().int(),
  }),
]);
export type ActivityItem = z.infer<typeof ActivityItemSchema>;

export const ActivitySchema = z.array(ActivityItemSchema);

/** An import sets both timestamps; anything later than this counts as an edit. */
const EDIT_AFTER_MS = 1000;

/**
 * Recent events, newest first: imports and last edits from the documents, plus analyses.
 * Analyses of documents that no longer exist are left out.
 */
export const buildActivity = (
  documents: readonly DocumentSummary[],
  analyses: readonly Pick<Analysis, "documentId" | "mappings" | "gaps" | "createdAt">[],
  limit: number,
): ActivityItem[] => {
  const titles = new Map(documents.map((d) => [d.id, d.title]));
  const items: ActivityItem[] = documents.flatMap((d) => {
    const imported = {
      kind: "imported" as const,
      documentId: d.id,
      title: d.title,
      at: d.createdAt,
    };
    const edited = Date.parse(d.updatedAt) - Date.parse(d.createdAt) > EDIT_AFTER_MS;
    return edited
      ? [imported, { kind: "edited" as const, documentId: d.id, title: d.title, at: d.updatedAt }]
      : [imported];
  });
  for (const a of analyses) {
    const title = titles.get(a.documentId);
    if (title === undefined) continue;
    items.push({
      kind: "analysed",
      documentId: a.documentId,
      title,
      at: a.createdAt,
      covered: a.mappings.filter((m) => m.coverage === "covered").length,
      partial: a.mappings.filter((m) => m.coverage === "partial").length,
      gaps: a.gaps.length,
    });
  }
  return items.sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, limit);
};
