import type { Block, DocumentSummary, PolicyDocument, TipTapNode } from "@policy-copilot/core";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/client.ts";
import { documents } from "../db/schema.ts";

export type NewDocument = {
  title: string;
  content: TipTapNode;
  blocks: Block[];
  source: Uint8Array;
  sourceName: string;
};

const summaryColumns = {
  id: documents.id,
  title: documents.title,
  createdAt: documents.createdAt,
  updatedAt: documents.updatedAt,
};
/** Everything except the .docx bytes, which nothing reads yet. */
const documentColumns = { ...summaryColumns, content: documents.content, blocks: documents.blocks };

const withIsoDates = <T extends { createdAt: Date; updatedAt: Date }>(row: T) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** An id that is not a uuid cannot exist; Postgres would reject the query rather than miss. */
const isId = (id: string) => z.uuid().safeParse(id).success;

/** Data access for documents. No business rules here; those live in the service. */
export const createDocumentRepository = (db: Database) => ({
  create: async (doc: NewDocument): Promise<PolicyDocument> => {
    const [row] = await db.insert(documents).values(doc).returning(documentColumns);
    if (!row) throw new Error("Insert returned no row.");
    return withIsoDates(row);
  },

  list: async (): Promise<DocumentSummary[]> => {
    const rows = await db
      .select(summaryColumns)
      .from(documents)
      .orderBy(desc(documents.createdAt), documents.id);
    return rows.map(withIsoDates);
  },

  /** Titles and block indexes of every document, for work across all policies. */
  listBlocks: async (): Promise<Pick<PolicyDocument, "id" | "title" | "blocks">[]> =>
    db
      .select({ id: documents.id, title: documents.title, blocks: documents.blocks })
      .from(documents)
      .orderBy(documents.title, documents.id),

  get: async (id: string): Promise<PolicyDocument | null> => {
    if (!isId(id)) return null;
    const [row] = await db.select(documentColumns).from(documents).where(eq(documents.id, id));
    return row ? withIsoDates(row) : null;
  },

  /** Content is untouched, so `updatedAt` is too: an open editor can still save. */
  rename: async (id: string, title: string): Promise<PolicyDocument | null> => {
    if (!isId(id)) return null;
    const [row] = await db
      .update(documents)
      .set({ title })
      .where(eq(documents.id, id))
      .returning(documentColumns);
    return row ? withIsoDates(row) : null;
  },

  /** Its analyses go with it (foreign key cascade). False if there was no such document. */
  remove: async (id: string): Promise<boolean> => {
    if (!isId(id)) return false;
    const rows = await db
      .delete(documents)
      .where(eq(documents.id, id))
      .returning({ id: documents.id });
    return rows.length > 0;
  },

  /**
   * Replaces a document's content and block index, but only if it is still at `baseUpdatedAt`
   * (compared to the millisecond, as the ISO string carries). "missing" if there is no such
   * document, "stale" if it has been saved since.
   */
  update: async (
    id: string,
    content: TipTapNode,
    blocks: Block[],
    baseUpdatedAt: string,
  ): Promise<PolicyDocument | "missing" | "stale"> => {
    if (!isId(id)) return "missing";
    const [row] = await db
      .update(documents)
      // Always moves forward by at least a millisecond (the precision clients see), so two
      // saves within the same millisecond still get different versions.
      .set({
        content,
        blocks,
        updatedAt: sql`greatest(now(), ${documents.updatedAt} + interval '1 millisecond')`,
      })
      .where(
        and(
          eq(documents.id, id),
          sql`date_trunc('milliseconds', ${documents.updatedAt}) = ${new Date(baseUpdatedAt)}`,
        ),
      )
      .returning(documentColumns);
    if (row) return withIsoDates(row);
    const [exists] = await db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.id, id));
    return exists ? "stale" : "missing";
  },
});

export type DocumentRepository = ReturnType<typeof createDocumentRepository>;
