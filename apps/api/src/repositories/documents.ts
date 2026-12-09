import type { Block, DocumentSummary, PolicyDocument, TipTapNode } from "@policy-copilot/core";
import { desc, eq } from "drizzle-orm";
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

  get: async (id: string): Promise<PolicyDocument | null> => {
    if (!isId(id)) return null;
    const [row] = await db.select(documentColumns).from(documents).where(eq(documents.id, id));
    return row ? withIsoDates(row) : null;
  },

  /** Replaces a document's content and block index. Null if there is no such document. */
  update: async (
    id: string,
    content: TipTapNode,
    blocks: Block[],
  ): Promise<PolicyDocument | null> => {
    if (!isId(id)) return null;
    const [row] = await db
      .update(documents)
      .set({ content, blocks, updatedAt: new Date() })
      .where(eq(documents.id, id))
      .returning(documentColumns);
    return row ? withIsoDates(row) : null;
  },
});

export type DocumentRepository = ReturnType<typeof createDocumentRepository>;
