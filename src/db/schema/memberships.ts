import { index, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";

import { collection } from "./collections";
import { item } from "./items";

export const membership = pgTable(
  "membership",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collection.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.collectionId] }),
    index("membership_collection_item_idx").on(
      table.collectionId,
      table.itemId
    ),
  ]
);
