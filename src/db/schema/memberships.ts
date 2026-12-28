import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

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
    // The first Membership leads an Item's path; later ones never take over.
    // Undo sends this back as a Date, which keeps milliseconds only.
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.collectionId] }),
    index("membership_collection_item_idx").on(
      table.collectionId,
      table.itemId
    ),
  ]
);

// A path from a Collection deleted while the Item was in Trash.
export const trashedMembershipRemoval = pgTable(
  "trashed_membership_removal",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    collectionId: uuid("collection_id").notNull(),
    path: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.collectionId] })]
);
