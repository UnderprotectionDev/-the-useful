import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, notExists, notInArray, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { membership, trashedMembershipRemoval } from "@/db/schema/memberships";
import { collectionPath } from "@/features/collections/hierarchy";
import type { MembershipReference } from "@/features/collections/schemas";

export const addMemberships = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string,
  collectionIds: string[]
) => {
  if (collectionIds.length === 0) {
    return [];
  }
  const targets = await tx
    .select({ id: collection.id })
    .from(collection)
    .where(
      and(
        eq(collection.ownerId, ownerId),
        inArray(collection.id, collectionIds)
      )
    )
    .for("key share");
  if (targets.length !== collectionIds.length) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  const memberships = await tx
    .insert(membership)
    .values(collectionIds.map((collectionId) => ({ itemId, collectionId })))
    .onConflictDoNothing()
    .returning({ collectionId: membership.collectionId });
  return memberships.map((entry) => entry.collectionId);
};

export const replaceMemberships = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string,
  collectionIds: string[]
) => {
  await addMemberships(tx, ownerId, itemId, collectionIds);
  await tx
    .delete(membership)
    .where(
      and(
        eq(membership.itemId, itemId),
        collectionIds.length === 0
          ? undefined
          : notInArray(membership.collectionId, collectionIds)
      )
    );
};

// Add one Collection to many Items; returns the Items that gained it.
export const addCollectionMemberships = async (
  tx: DatabaseTransaction,
  collectionId: string,
  itemIds: string[]
) => {
  if (itemIds.length === 0) {
    return [];
  }
  const added = await tx
    .insert(membership)
    .values(itemIds.map((itemId) => ({ itemId, collectionId })))
    .onConflictDoNothing()
    .returning({ itemId: membership.itemId });
  return added.map((entry) => entry.itemId);
};

// Remove one Collection from many Items; returns the Items that lost it.
export const removeCollectionMemberships = async (
  tx: DatabaseTransaction,
  collectionId: string,
  itemIds: string[]
) => {
  if (itemIds.length === 0) {
    return [];
  }
  const removed = await tx
    .delete(membership)
    .where(
      and(
        eq(membership.collectionId, collectionId),
        inArray(membership.itemId, itemIds)
      )
    )
    .returning({ itemId: membership.itemId });
  return removed.map((entry) => entry.itemId);
};

// Remove one Item–Collection pair; reports whether a Membership existed.
export const removeMembership = async (
  tx: DatabaseTransaction,
  itemId: string,
  collectionId: string
) => {
  const removed = await tx
    .delete(membership)
    .where(
      and(
        eq(membership.itemId, itemId),
        eq(membership.collectionId, collectionId)
      )
    )
    .returning({ collectionId: membership.collectionId });
  return removed.length > 0;
};

// Resolve all current Membership paths from the owner's Collection tree.
export const membershipReferences = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemIds: string[]
) => {
  const [collections, memberships] = await Promise.all([
    tx
      .select({
        id: collection.id,
        name: collection.name,
        parentId: collection.parentId,
        createdByConnectionId: collection.createdByConnectionId,
      })
      .from(collection)
      .where(eq(collection.ownerId, ownerId)),
    tx
      .select({
        itemId: membership.itemId,
        collectionId: membership.collectionId,
      })
      .from(membership)
      .innerJoin(collection, eq(collection.id, membership.collectionId))
      .where(
        and(
          eq(collection.ownerId, ownerId),
          inArray(membership.itemId, itemIds)
        )
      )
      .orderBy(asc(collection.name), asc(collection.id)),
  ]);
  const collectionById = new Map(collections.map((entry) => [entry.id, entry]));
  const paths = new Map<string, MembershipReference[]>();
  for (const entry of memberships) {
    const target = collectionById.get(entry.collectionId);
    if (target !== undefined) {
      const path = collectionPath(collections, target);
      const previous = paths.get(entry.itemId) ?? [];
      paths.set(entry.itemId, [
        ...previous,
        {
          collectionId: entry.collectionId,
          path,
          ...(target.createdByConnectionId !== null && {
            createdByConnectionId: target.createdByConnectionId,
          }),
        },
      ]);
    }
  }
  return paths;
};

export const membershipPaths = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemIds: string[]
) => {
  const references = await membershipReferences(tx, ownerId, itemIds);
  return new Map(
    [...references].map(([id, entries]) => [
      id,
      entries.map(({ path }) => path),
    ])
  );
};

// Correlated predicate over actual Membership rows, for Item discovery queries.
export const withoutMembership = (
  db: Pick<DatabaseTransaction, "select">,
  itemId: SQLWrapper
) =>
  notExists(
    db
      .select({ itemId: membership.itemId })
      .from(membership)
      .where(eq(membership.itemId, itemId))
  );

// Serializes Collection deletion against Trash, Restore and permanent deletion.
export const recordTrashedMembershipRemovals = async (
  tx: DatabaseTransaction,
  ownerId: string,
  subtree: SQL
) => {
  await tx.execute(sql`${subtree}
    SELECT i.id FROM item i
    WHERE i.owner_id = ${ownerId} AND EXISTS (
      SELECT 1 FROM membership m JOIN descendants d ON d.id = m.collection_id
      WHERE m.item_id = i.id
    )
    ORDER BY i.id FOR UPDATE OF i`);

  const rows = await tx.execute(
    sql`${subtree}
    SELECT m.item_id AS "itemId", m.collection_id AS "collectionId"
    FROM membership m JOIN descendants d ON d.id = m.collection_id
    JOIN item i ON i.id = m.item_id
    WHERE i.owner_id = ${ownerId} AND i.lifecycle = 'trashed'`
  );
  const affected = z
    .array(z.object({ itemId: z.uuid(), collectionId: z.uuid() }))
    .parse(rows);
  if (affected.length === 0) {
    return;
  }
  const references = await membershipReferences(tx, ownerId, [
    ...new Set(affected.map(({ itemId }) => itemId)),
  ]);
  const removed = affected.flatMap(({ itemId, collectionId }) => {
    const reference = references
      .get(itemId)
      ?.find((entry) => entry.collectionId === collectionId);
    return reference ? [{ itemId, ...reference }] : [];
  });
  if (removed.length > 0) {
    await tx
      .insert(trashedMembershipRemoval)
      .values(removed)
      .onConflictDoNothing();
  }
};
