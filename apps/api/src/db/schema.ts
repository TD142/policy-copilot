import type { Block, TipTapNode } from "@policy-copilot/core";
import { customType, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
