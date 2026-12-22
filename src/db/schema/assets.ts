import type { SQLWrapper } from "drizzle-orm";
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import type { UploadedAttachment } from "@/features/assets/schemas";

import { user } from "./auth";
import { objectJson } from "./object-json";
import { searchText, searchVector, tsvector } from "./search-expressions";

const assetSearchDocument = sql`CASE WHEN "encoding" IS NOT NULL THEN ${searchText(sql.identifier("filename"))} END`;

export const textualAssetFilter = (table: { encoding: SQLWrapper }) =>
  sql`${table.encoding} IS NOT NULL`;

export const asset = pgTable(
  "asset",
  {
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
    searchText: text("search_text").generatedAlwaysAs(assetSearchDocument),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      searchVector(assetSearchDocument)
    ),
  },
  (table) => [
    index("asset_search_fts_idx")
      .using("gin", table.searchVector)
      .where(textualAssetFilter(table)),
    index("asset_search_trgm_idx")
      .using("gin", table.searchText.op("gin_trgm_ops"))
      .where(textualAssetFilter(table)),
  ]
);

// Durable work for private storage cleanup after metadata is committed.
// Asset IDs are generated once and are never reused.
export const pendingAssetDeletion = pgTable("pending_asset_deletion", {
  assetId: uuid("asset_id").primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id),
});

export const agentUploadBatch = pgTable(
  "agent_upload_batch",
  {
    id: uuid().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id),
    connectionId: text("connection_id").notNull(),
    assetIds: uuid("asset_ids").array().notNull(),
    prepared: objectJson<{ attachments: UploadedAttachment[] }>(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("agent_upload_batch_expiry_idx").on(table.ownerId, table.expiresAt),
  ]
);
