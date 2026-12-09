import type { Block, Gap, Mapping, TipTapNode } from "@policy-copilot/core";
import {
  customType,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
});

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
};

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  content: jsonb("content").$type<TipTapNode>().notNull(),
  blocks: jsonb("blocks").$type<Block[]>().notNull(),
  /** The uploaded .docx, kept so documents can be re-imported when the importer improves. */
  source: bytea("source").notNull(),
  sourceName: text("source_name").notNull(),
  ...timestamps,
});

export const analyses = pgTable(
  "analyses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    /** Hash of the analysed text, model and prompt version; see analysisCacheKey. */
    cacheKey: text("cache_key").notNull(),
    mappings: jsonb("mappings").$type<Mapping[]>().notNull(),
    gaps: jsonb("gaps").$type<Gap[]>().notNull(),
    dropped: integer("dropped").notNull(),
    model: text("model").notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [unique().on(t.documentId, t.cacheKey)],
);
