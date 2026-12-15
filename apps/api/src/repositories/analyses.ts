import type { Analysis, Gap, Mapping } from "@policy-copilot/core";
import { and, desc, eq } from "drizzle-orm";
import type { Database } from "../db/client.ts";
import { analyses } from "../db/schema.ts";

export type NewAnalysis = {
  documentId: string;
  cacheKey: string;
  mappings: Mapping[];
  gaps: Gap[];
  dropped: number;
  model: string;
};

const analysisColumns = {
  documentId: analyses.documentId,
  mappings: analyses.mappings,
  gaps: analyses.gaps,
  dropped: analyses.dropped,
  model: analyses.model,
  createdAt: analyses.createdAt,
};

const withIsoDate = <T extends { createdAt: Date }>(row: T) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
});

/** Stored, already-grounded analyses, looked up by document and cache key. */
export const createAnalysisRepository = (db: Database) => ({
  find: async (documentId: string, cacheKey: string): Promise<Analysis | null> => {
    const [row] = await db
      .select(analysisColumns)
      .from(analyses)
      .where(and(eq(analyses.documentId, documentId), eq(analyses.cacheKey, cacheKey)));
    return row ? withIsoDate(row) : null;
  },

  latest: async (documentId: string): Promise<Analysis | null> => {
    const [row] = await db
      .select(analysisColumns)
      .from(analyses)
      .where(eq(analyses.documentId, documentId))
      .orderBy(desc(analyses.createdAt))
      .limit(1);
    return row ? withIsoDate(row) : null;
  },

  /** Each document's most recent analysis, with the cache key it was stored under. */
  latestPerDocument: async () => {
    const rows = await db
      .selectDistinctOn([analyses.documentId], { ...analysisColumns, cacheKey: analyses.cacheKey })
      .from(analyses)
      .orderBy(analyses.documentId, desc(analyses.createdAt));
    return rows.map(withIsoDate);
  },

  /** The most recent analyses across all documents, newest first. */
  recent: async (limit: number) => {
    const rows = await db
      .select(analysisColumns)
      .from(analyses)
      .orderBy(desc(analyses.createdAt))
      .limit(limit);
    return rows.map(withIsoDate);
  },

  /** Two concurrent requests for the same analysis both store it; the second one wins. */
  save: async (analysis: NewAnalysis): Promise<Analysis> => {
    const [row] = await db
      .insert(analyses)
      .values(analysis)
      .onConflictDoUpdate({
        target: [analyses.documentId, analyses.cacheKey],
        set: { ...analysis, createdAt: new Date() },
      })
      .returning(analysisColumns);
    if (!row) throw new Error("Insert returned no row.");
    return withIsoDate(row);
  },
});

export type AnalysisRepository = ReturnType<typeof createAnalysisRepository>;
