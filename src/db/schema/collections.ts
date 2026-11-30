import { bigint, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const collection = pgTable(
  "collection",
  {
    id: uuid().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => collection.id),
    name: text().notNull(),
    purpose: text().notNull().default(""),
    description: text().notNull().default(""),
    notes: text().notNull().default(""),
    guidanceRevision: bigint("guidance_revision", { mode: "number" })
      .notNull()
      .default(0),
  },
  (table) => [
    unique("collection_sibling_name")
      .on(table.ownerId, table.parentId, table.name)
      .nullsNotDistinct(),
  ]
);

export const collectionInitialization = pgTable("collection_initialization", {
  ownerId: text("owner_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
});
