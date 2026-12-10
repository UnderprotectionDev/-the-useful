import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { collectionViews } from "@/features/collections/schemas";

import { user } from "./auth";
import { searchText, searchVector } from "./search-expressions";

export const collectionView = pgEnum("collection_view", collectionViews);

export const collection = pgTable(
  "collection",
  {
    id: uuid().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => collection.id),
    name: text().notNull(),
    defaultView: collectionView("default_view").notNull().default("list"),
    purpose: text().notNull().default(""),
    description: text().notNull().default(""),
    notes: text().notNull().default(""),
    guidanceRevision: bigint("guidance_revision", { mode: "number" })
      .notNull()
      .default(0),
  },
  (table) => [
    index("collection_search_fts_idx").using(
      "gin",
      searchVector(searchText(table.name, table.description))
    ),
    index("collection_search_trgm_idx").using(
      "gin",
      sql`${searchText(table.name, table.description)} gin_trgm_ops`
    ),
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
