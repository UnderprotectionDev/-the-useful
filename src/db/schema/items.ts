import { sql } from "drizzle-orm";
import {
  check,
  date,
  doublePrecision,
  index,
  integer,
  bigint,
  boolean,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";

import {
  itemTypes,
  relationshipTypes,
  stances,
  validities,
} from "@/features/items/schemas";
import type {
  ContentDocument,
  LinkMetadata,
  Origin,
  PreviousLifecycle,
} from "@/features/items/schemas";

import { asset } from "./assets";
import { apikey, user } from "./auth";
import { objectJson } from "./object-json";
import { searchText, searchVector, tsvector } from "./search-expressions";

export const lifecycle = pgEnum("item_lifecycle", [
  "active",
  "archived",
  "trashed",
]);
export const maturity = pgEnum("item_maturity", ["raw", "reviewed"]);
export const validity = pgEnum("item_validity", validities);
export const stance = pgEnum("item_stance", stances);
export const itemType = pgEnum("item_type", itemTypes);
export const item = pgTable(
  "item",
  {
    id: uuid().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text().notNull(),
    content: objectJson<ContentDocument>().notNull(),
    notes: text().notNull().default(""),
    description: text(),
    usage: text(),
    scope: text(),
    compatibility: text(),
    revision: bigint({ mode: "number" }).notNull().default(0),
    agentEditLocked: boolean("agent_edit_locked").notNull().default(false),
    createdByConnectionId: text("created_by_connection_id").references(
      () => apikey.id
    ),
    agentDescription: text("agent_description"),
    agentDescriptionOrigin: text("agent_description_origin").$type<Origin>(),
    agentObservation: text("agent_observation"),
    agentContentBlocks: integer("agent_content_blocks")
      .array()
      .notNull()
      .default([]),
    agentAssetIds: uuid("agent_asset_ids").array().notNull().default([]),
    agentTags: text("agent_tags").array().notNull().default([]),
    // The title and summary as the Agent wrote them; a different current value
    // means the owner changed it.
    agentTitle: text("agent_title"),
    agentSummary: text("agent_summary"),
    // The latest Agent revision and the files it added, for the Item timeline.
    agentRevisedAt: timestamp("agent_revised_at", { withTimezone: true }),
    agentRevisionFiles: text("agent_revision_files")
      .array()
      .notNull()
      .default([]),
    itemType: itemType("item_type"),
    stance: stance().notNull().default("unspecified"),
    tags: text().array().notNull().default([]),
    lifecycle: lifecycle().notNull().default("active"),
    previousLifecycle:
      lifecycle("previous_lifecycle").$type<PreviousLifecycle>(),
    maturity: maturity().notNull().default("raw"),
    // When the owner last marked the Item Reviewed; cleared on return to Raw.
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    validity: validity().notNull().default("unspecified"),
    origin: text().$type<Origin>().notNull().default("user"),
    // Owner navigation preference: a pinned Item is a top-bar destination.
    pinned: boolean().notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("item_owner_lifecycle_created_id_idx").on(
      table.ownerId,
      table.lifecycle,
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
      table.itemType,
      table.validity
    ),
    check(
      "item_previous_lifecycle",
      sql`CASE WHEN ${table.lifecycle} = 'trashed'
    THEN ${table.previousLifecycle} IS NOT NULL AND ${table.previousLifecycle} IN ('active', 'archived')
    ELSE ${table.previousLifecycle} IS NULL END`
    ),
  ]
);

// Kept off Item so ordinary reads and RETURNING do not carry the document.
export const itemSearch = pgTable(
  "item_search",
  {
    itemId: uuid("item_id")
      .primaryKey()
      .references(() => item.id, { onDelete: "cascade" }),
    document: text().notNull(),
    vector: tsvector().generatedAlwaysAs(
      searchVector(sql.identifier("document"))
    ),
  },
  (table) => [
    index("item_search_document_fts_idx").using("gin", table.vector),
    index("item_search_document_trgm_idx").using(
      "gin",
      table.document.op("gin_trgm_ops")
    ),
  ]
);

export const itemVerification = pgTable(
  "item_verification",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    revision: bigint({ mode: "number" }).notNull(),
    scope: text().notNull(),
    version: text().notNull(),
    conditions: text().notNull(),
    date: date().notNull(),
    notes: text().notNull(),
    origin: text().$type<Origin>().notNull(),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    // Retired by edits that so far could only be writing corrections, so the
    // owner can still confirm them as such.
    reinstatable: boolean().notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.revision] }),
    uniqueIndex("item_verification_current_idx")
      .on(table.itemId)
      .where(sql`${table.retiredAt} IS NULL`),
  ]
);

export const itemAsset = pgTable(
  "item_asset",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => asset.id),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.assetId] }),
    index("item_asset_asset_idx").on(table.assetId),
  ]
);
// Retain previous attachments for undo/re-add without exposing them in Content.
// Permanent Item deletion considers both current and retained references.
export const itemRetainedAsset = pgTable(
  "item_retained_asset",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => asset.id),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.assetId] }),
    index("item_retained_asset_asset_idx").on(table.assetId),
  ]
);

export const itemRegionComment = pgTable(
  "item_region_comment",
  {
    id: uuid().primaryKey(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => asset.id),
    x: doublePrecision().notNull(),
    y: doublePrecision().notNull(),
    width: doublePrecision().notNull(),
    height: doublePrecision().notNull(),
    text: text().notNull(),
    createdRevision: bigint("created_revision", { mode: "number" }).notNull(),
  },
  (table) => [
    index("item_region_comment_asset_idx").on(table.assetId),
    index("item_region_comment_item_idx").on(
      table.itemId,
      table.createdRevision
    ),
    check(
      "item_region_comment_bounds",
      sql`${table.x} >= 0 AND ${table.y} >= 0 AND ${table.width} > 0 AND ${table.height} > 0
        AND ${table.x} + ${table.width} <= 1 AND ${table.y} + ${table.height} <= 1`
    ),
  ]
);
const sourceSearchDocument = searchText(
  sql.identifier("url"),
  sql.identifier("project"),
  sql.identifier("commit"),
  sql.identifier("document"),
  sql`"metadata"->>'title'`,
  sql`"metadata"->>'description'`,
  sql`"metadata"->>'site'`
);

export const itemSource = pgTable(
  "item_source",
  {
    id: uuid().primaryKey(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    url: text(),
    normalizedUrl: text("normalized_url"),
    project: text(),
    commit: text(),
    document: text(),
    metadata: objectJson<LinkMetadata>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    searchText: text("search_text").generatedAlwaysAs(sourceSearchDocument),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      searchVector(sourceSearchDocument)
    ),
  },
  (table) => [
    index("source_search_fts_idx").using("gin", table.searchVector),
    index("source_search_trgm_idx").using(
      "gin",
      table.searchText.op("gin_trgm_ops")
    ),
    index("item_source_item_id_idx").on(table.itemId, table.id),
    index("item_source_normalized_url_idx").using("hash", table.normalizedUrl),
  ]
);

export const relationshipType = pgEnum("relationship_type", relationshipTypes);
export const relationship = pgTable(
  "relationship",
  {
    sourceItemId: uuid("source_item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    targetItemId: uuid("target_item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    type: relationshipType().notNull(),
    origin: text().$type<Origin>().notNull().default("user"),
    createdByConnectionId: text("created_by_connection_id"),
  },
  (table) => [
    primaryKey({
      columns: [table.sourceItemId, table.targetItemId, table.type],
    }),
    index("relationship_target_idx").on(table.targetItemId),
    check(
      "relationship_distinct_items",
      sql`${table.sourceItemId} <> ${table.targetItemId}`
    ),
  ]
);
