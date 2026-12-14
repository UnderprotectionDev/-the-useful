import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, notExists, notInArray } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { membership } from "@/db/schema/memberships";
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
  const collections = await tx
    .select({
      id: collection.id,
      name: collection.name,
      parentId: collection.parentId,
    })
    .from(collection)
    .where(eq(collection.ownerId, ownerId));
  const memberships = await tx
    .select({
      itemId: membership.itemId,
      collectionId: membership.collectionId,
    })
    .from(membership)
    .innerJoin(collection, eq(collection.id, membership.collectionId))
    .where(
      and(eq(collection.ownerId, ownerId), inArray(membership.itemId, itemIds))
    )
    .orderBy(asc(collection.name), asc(collection.id));
  const collectionById = new Map(collections.map((entry) => [entry.id, entry]));
  const paths = new Map<string, MembershipReference[]>();
  for (const entry of memberships) {
    const target = collectionById.get(entry.collectionId);
    if (target !== undefined) {
      const path = collectionPath(collections, target);
      const previous = paths.get(entry.itemId) ?? [];
      paths.set(entry.itemId, [
        ...previous,
        { collectionId: entry.collectionId, path },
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
