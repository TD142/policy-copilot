import {
  PolicyDocumentSchema,
  type Block,
  type DocumentSummary,
  type PolicyDocument,
  type TipTapNode,
} from "@policy-copilot/core";
import type { DatabaseSync } from "node:sqlite";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS documents (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    content     TEXT NOT NULL,
    blocks      TEXT NOT NULL,
    source      BLOB NOT NULL,
    source_name TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  )`;

type Row = {
  id: string;
  title: string;
  content: string;
  blocks: string;
  created_at: string;
  updated_at: string;
};

const toDocument = (row: Row): PolicyDocument =>
  PolicyDocumentSchema.parse({
    id: row.id,
    title: row.title,
    content: JSON.parse(row.content),
    blocks: JSON.parse(row.blocks),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

export type NewDocument = {
  title: string;
  content: TipTapNode;
  blocks: Block[];
  /** The uploaded .docx, kept so documents can be re-imported when the importer improves. */
  source: Uint8Array;
  sourceName: string;
};

/** SQL for the documents table. No business rules here; those live in the service. */
export const createDocumentRepository = (db: DatabaseSync) => {
  db.exec(SCHEMA);

  const insert = db.prepare(
    `INSERT INTO documents (id, title, content, blocks, source, source_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const selectAll = db.prepare(
    "SELECT id, title, created_at, updated_at FROM documents ORDER BY created_at DESC, id",
  );
  const selectOne = db.prepare(
    "SELECT id, title, content, blocks, created_at, updated_at FROM documents WHERE id = ?",
  );
  const update = db.prepare(
    "UPDATE documents SET content = ?, blocks = ?, updated_at = ? WHERE id = ?",
  );

  const get = (id: string): PolicyDocument | null => {
    const row = selectOne.get(id) as Row | undefined;
    return row ? toDocument(row) : null;
  };

  return {
    create: (doc: NewDocument): PolicyDocument => {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      insert.run(
        id,
        doc.title,
        JSON.stringify(doc.content),
        JSON.stringify(doc.blocks),
        doc.source,
        doc.sourceName,
        now,
        now,
      );
      return {
        id,
        title: doc.title,
        content: doc.content,
        blocks: doc.blocks,
        createdAt: now,
        updatedAt: now,
      };
    },

    list: (): DocumentSummary[] =>
      (selectAll.all() as Omit<Row, "content" | "blocks">[]).map((r) => ({
        id: r.id,
        title: r.title,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),

    get,

    /** Replaces a document's content and block index. Null if there is no such document. */
    update: (id: string, content: TipTapNode, blocks: Block[]): PolicyDocument | null => {
      const result = update.run(
        JSON.stringify(content),
        JSON.stringify(blocks),
        new Date().toISOString(),
        id,
      );
      return result.changes ? get(id) : null;
    },
  };
};

export type DocumentRepository = ReturnType<typeof createDocumentRepository>;
