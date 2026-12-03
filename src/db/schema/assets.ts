import { bigint, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const asset = pgTable("asset", {
  id: uuid().primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  filename: text().notNull(),
  sha256: text(),
  mediaType: text("media_type"),
  encoding: text(),
  width: bigint({ mode: "number" }),
  height: bigint({ mode: "number" }),
});

// Durable work for private storage cleanup after metadata is committed.
// Asset IDs are generated once and are never reused.
export const pendingAssetDeletion = pgTable("pending_asset_deletion", {
  assetId: uuid("asset_id").primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id),
});
