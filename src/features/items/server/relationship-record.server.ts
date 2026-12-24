import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { item, relationship } from "@/db/schema/items";
import type { Origin, RelationshipInput } from "@/features/items/schemas";

import type { ItemVisibility } from "./item-record.server";

export interface AgentAttribution {
  connectionId: string;
  origin: Extract<Origin, `agent:${string}`>;
}

// A Relationship is written only between two of the owner's Items outside Trash.
const lockEndpoints = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: RelationshipInput
) => {
  const endpoints = await tx
    .select({ id: item.id })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        inArray(item.id, [input.sourceItemId, input.targetItemId]),
        ne(item.lifecycle, "trashed")
      )
    )
    .orderBy(asc(item.id))
    .for("share");
  if (endpoints.length !== 2) {
    throw new ORPCError("NOT_FOUND", { message: "Item not found." });
  }
};

// Accept the caller's transaction so a new Item and its Relationship can
// be published together. Neither endpoint is updated by this operation.
export const insertRelationship = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: RelationshipInput,
  agent?: AgentAttribution
) => {
  if (input.sourceItemId === input.targetItemId) {
    throw new ORPCError("BAD_REQUEST", { message: "Select a different Item." });
  }
  await lockEndpoints(tx, ownerId, input);
  await tx
    .insert(relationship)
    .values({
      ...input,
      origin: agent?.origin,
      createdByConnectionId: agent?.connectionId,
    })
    .onConflictDoNothing();
};

// Reports whether this call removed the edge. As with adding, neither endpoint
// is updated.
export const deleteRelationship = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: RelationshipInput
) => {
  await lockEndpoints(tx, ownerId, input);
  const removed = await tx
    .delete(relationship)
    .where(
      and(
        eq(relationship.sourceItemId, input.sourceItemId),
        eq(relationship.targetItemId, input.targetItemId),
        eq(relationship.type, input.type)
      )
    )
    .returning({ type: relationship.type });
  return removed.length > 0;
};

export const relationshipReferenceFields = {
  sourceItemId: relationship.sourceItemId,
  targetItemId: relationship.targetItemId,
  type: relationship.type,
  origin: relationship.origin,
  createdByConnectionId: relationship.createdByConnectionId,
  otherItemId: item.id,
  title: item.title,
  itemType: item.itemType,
  lifecycle: item.lifecycle,
};

export const relationshipReferenceRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  itemId: string,
  visibility: ItemVisibility
) =>
  db
    .select(relationshipReferenceFields)
    .from(relationship)
    .innerJoin(
      item,
      eq(
        item.id,
        sql`CASE WHEN ${relationship.sourceItemId} = ${itemId} THEN ${relationship.targetItemId} ELSE ${relationship.sourceItemId} END`
      )
    )
    .where(
      and(
        eq(item.ownerId, ownerId),
        visibility === "library" ? ne(item.lifecycle, "trashed") : undefined,
        or(
          eq(relationship.sourceItemId, itemId),
          eq(relationship.targetItemId, itemId)
        )
      )
    )
    .orderBy(asc(item.title), asc(item.id), asc(relationship.type));

export const asRelationshipReference = ({
  otherItemId,
  title,
  itemType,
  lifecycle,
  createdByConnectionId,
  ...reference
}: Awaited<ReturnType<typeof relationshipReferenceRows>>[number]) => ({
  ...reference,
  otherItem: { id: otherItemId, title, itemType, lifecycle },
  ...(createdByConnectionId === null ? {} : { createdByConnectionId }),
});
