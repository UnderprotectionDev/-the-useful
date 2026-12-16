import { and, eq, inArray, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { apikey } from "@/db/schema/auth";
import { collection } from "@/db/schema/collections";
import { item } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import { connectionName } from "@/features/agent-access/schemas";

import {
  collectionFields,
  collectionOriginFields,
  collectionOriginMatch,
  guidanceFields,
} from "./collection-lookup.server";
import { descendants } from "./descendants.server";

// Subqueries selecting one Collection subtree and the Items filed anywhere in
// it. Trashed Items are never selected.
export const subtreeExportScope = (
  ownerId: string,
  rootId: string,
  includeArchived: boolean
) => ({
  collections: sql`(${descendants(ownerId, rootId)} SELECT id FROM descendants)`,
  items: sql`(${descendants(ownerId, rootId)}
    SELECT m.item_id FROM membership m
    JOIN descendants d ON m.collection_id = d.id
    JOIN item i ON i.id = m.item_id
    WHERE i.owner_id = ${ownerId}
      AND ${includeArchived ? sql`i.lifecycle IN ('active', 'archived')` : sql`i.lifecycle = 'active'`})`,
});
export type ExportScope = ReturnType<typeof subtreeExportScope>;

export const readExportCollections = async (
  tx: DatabaseTransaction,
  ownerId: string,
  scope?: ExportScope
) => {
  const entries = await tx
    .select({
      ...collectionFields,
      ...guidanceFields,
      defaultView: collection.defaultView,
      agent: collectionOriginFields,
    })
    .from(collection)
    .leftJoin(apikey, collectionOriginMatch(ownerId))
    .where(
      and(
        eq(collection.ownerId, ownerId),
        scope && inArray(collection.id, scope.collections)
      )
    )
    .orderBy(collection.id);
  return entries.map(({ agent, ...entry }) => ({
    ...entry,
    origin: agent
      ? {
          kind: "agent",
          connectionId: agent.connectionId,
          name: connectionName(agent.name),
        }
      : { kind: "user" },
  }));
};

export const readExportMemberships = async (
  tx: DatabaseTransaction,
  ownerId: string,
  scope?: ExportScope
) =>
  await tx
    .select({
      collectionId: membership.collectionId,
      itemId: membership.itemId,
    })
    .from(membership)
    .innerJoin(collection, eq(collection.id, membership.collectionId))
    .innerJoin(item, eq(item.id, membership.itemId))
    .where(
      and(
        eq(collection.ownerId, ownerId),
        eq(item.ownerId, ownerId),
        scope && inArray(membership.collectionId, scope.collections),
        scope && inArray(membership.itemId, scope.items)
      )
    )
    .orderBy(membership.collectionId, membership.itemId);
