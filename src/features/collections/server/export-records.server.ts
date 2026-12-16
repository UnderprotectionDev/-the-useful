import { and, eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { apikey } from "@/db/schema/auth";
import { collection } from "@/db/schema/collections";
import { item } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import { connectionName } from "@/features/agent-access/schemas";

import { collectionFields, guidanceFields } from "./collection-lookup.server";

export const readExportCollections = async (
  tx: DatabaseTransaction,
  ownerId: string
) => {
  const entries = await tx
    .select({
      ...collectionFields,
      ...guidanceFields,
      defaultView: collection.defaultView,
      agent: { connectionId: apikey.id, name: apikey.name },
    })
    .from(collection)
    .leftJoin(
      apikey,
      and(
        eq(apikey.id, collection.createdByConnectionId),
        eq(apikey.referenceId, ownerId)
      )
    )
    .where(eq(collection.ownerId, ownerId))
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
  ownerId: string
) =>
  await tx
    .select({
      collectionId: membership.collectionId,
      itemId: membership.itemId,
    })
    .from(membership)
    .innerJoin(collection, eq(collection.id, membership.collectionId))
    .innerJoin(item, eq(item.id, membership.itemId))
    .where(and(eq(collection.ownerId, ownerId), eq(item.ownerId, ownerId)))
    .orderBy(membership.collectionId, membership.itemId);
