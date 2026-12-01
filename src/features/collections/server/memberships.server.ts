import { ORPCError } from "@orpc/server";
import { and, eq, inArray } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { membership } from "@/db/schema/memberships";

export const addInitialMemberships = async (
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
    .returning({ collectionId: membership.collectionId });
  return memberships.map((entry) => entry.collectionId);
};
