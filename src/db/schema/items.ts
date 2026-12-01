import {
  bigint,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  unique,
} from "drizzle-orm/pg-core";

import { itemTypes, stances } from "@/features/items/schemas";
import type {
  LinkMetadata,
  Origin,
  StoredContent,
} from "@/features/items/schemas";

import { asset } from "./assets";
import { user } from "./auth";

export const lifecycle = pgEnum("item_lifecycle", [
  "active",
  "archived",
  "trashed",
]);
export const maturity = pgEnum("item_maturity", ["raw", "reviewed"]);
export const validity = pgEnum("item_validity", [
  "unspecified",
  "verified",
  "needs-reverification",
  "deprecated",
]);
export const stance = pgEnum("item_stance", stances);
export const itemType = pgEnum("item_type", itemTypes);
export const item = pgTable("item", {
  id: uuid().primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  title: text().notNull(),
  notes: text().notNull().default(""),
  description: text(),
  usage: text(),
  scope: text(),
  agentDescription: text("agent_description"),
  agentDescriptionOrigin: text("agent_description_origin").$type<Origin>(),
  itemType: itemType("item_type"),
  stance: stance().notNull().default("unspecified"),
  tags: text().array().notNull().default([]),
  lifecycle: lifecycle().notNull().default("active"),
  maturity: maturity().notNull().default("raw"),
  validity: validity().notNull().default("unspecified"),
  origin: text().$type<Origin>().notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

export const itemContent = pgTable(
  "item_content",
  {
    id: uuid().primaryKey(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    position: bigint({ mode: "number" }).notNull(),
    content: jsonb().$type<StoredContent>().notNull(),
    assetId: uuid("asset_id").references(() => asset.id),
  },
  (table) => [unique("item_content_position").on(table.itemId, table.position)]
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
    metadata: jsonb().$type<LinkMetadata>().notNull().default({}),
  },
  (table) => [
    index("item_source_normalized_url_idx").using("hash", table.normalizedUrl),
  ]
);
