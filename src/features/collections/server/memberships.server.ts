import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, notExists, notInArray, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows } from "@/db/json-rows.server";
import { collection } from "@/db/schema/collections";
import { membership, trashedMembershipRemoval } from "@/db/schema/memberships";
import { collectionPath } from "@/features/collections/hierarchy";
import type { MembershipReference } from "@/features/collections/schemas";

export const addMemberships = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string,
  collectionIds: string[],
  createdAt?: Date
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
    .values(
      collectionIds.map((collectionId) => ({ itemId, collectionId, createdAt }))
    )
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
  items: { itemId: string; addedAt?: Date }[]
) => {
  if (items.length === 0) {
    return [];
  }
  const added = await tx
    .insert(membership)
    .values(
      items.map(({ itemId, addedAt }) => ({
        itemId,
        collectionId,
        createdAt: addedAt,
      }))
    )
    .onConflictDoNothing()
    .returning({ itemId: membership.itemId });
  return added.map((entry) => entry.itemId);
};

// Remove one Collection from many Items; returns the Items that lost it and
// when each was added.
export const removeCollectionMemberships = async (
  tx: DatabaseTransaction,
  collectionId: string,
  itemIds: string[]
) => {
  if (itemIds.length === 0) {
    return [];
  }
  return await tx
    .delete(membership)
    .where(
      and(
        eq(membership.collectionId, collectionId),
        inArray(membership.itemId, itemIds)
      )
    )
    .returning({ itemId: membership.itemId, addedAt: membership.createdAt });
};

// Remove one Item–Collection pair; returns when it was added, if it existed.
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
    .returning({ createdAt: membership.createdAt });
  return removed[0]?.createdAt;
};

const collectionReferenceFields = {
  id: collection.id,
  name: collection.name,
  parentId: collection.parentId,
  createdByConnectionId: collection.createdByConnectionId,
};

const membershipReferenceFields = {
  itemId: membership.itemId,
  collectionId: membership.collectionId,
};

const membershipReferenceRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: SQL | undefined,
  collectionsScope?: SQL
) => ({
  collections: db
    .select(collectionReferenceFields)
    .from(collection)
    .where(and(eq(collection.ownerId, ownerId), collectionsScope)),
  memberships: db
    .select(membershipReferenceFields)
    .from(membership)
    .innerJoin(collection, eq(collection.id, membership.collectionId))
    .where(and(eq(collection.ownerId, ownerId), scope))
    .orderBy(
      asc(membership.createdAt),
      asc(collection.name),
      asc(collection.id)
    ),
});

export const membershipReferenceSnapshot = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: SQL | ((itemId: SQLWrapper) => SQL | undefined),
  collectionsScope?: SQL
) => {
  const itemScope =
    typeof scope === "function"
      ? scope(membership.itemId)
      : and(
          sql`EXISTS (${scope})`,
          sql`${membership.itemId} = ANY(ARRAY(${scope}))`
        );
  const rows = membershipReferenceRows(
    db,
    ownerId,
    itemScope,
    collectionsScope ??
      (typeof scope === "function" ? undefined : sql`EXISTS (${scope})`)
  );
  return {
    collections: jsonRows(rows.collections, collectionReferenceFields),
    memberships: jsonRows(rows.memberships, membershipReferenceFields),
  };
};

export const resolveMembershipReferences = (
  collections: Pick<
    typeof collection.$inferSelect,
    keyof typeof collectionReferenceFields
  >[],
  memberships: Pick<
    typeof membership.$inferSelect,
    keyof typeof membershipReferenceFields
  >[]
) => {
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

const membershipReferences = async (
  tx: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  itemIds: string[]
) => {
  const rows = membershipReferenceRows(
    tx,
    ownerId,
    inArray(membership.itemId, itemIds)
  );
  const [collections, memberships] = await Promise.all([
    rows.collections,
    rows.memberships,
  ]);
  return resolveMembershipReferences(collections, memberships);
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
