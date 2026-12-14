import { and, eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { user } from "@/db/schema/auth";
import { collection } from "@/db/schema/collections";

import {
  collectionDatabase,
  collectionFields,
  collectionParentFilter,
} from "./collection-lookup.server";

export interface Hierarchy {
  tx: DatabaseTransaction;
  ownerId: string;
}

export const lockCollectionHierarchy = async (
  tx: DatabaseTransaction,
  ownerId: string
) => {
  // Serialize hierarchy writes without blocking foreign keys to the owner.
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("no key update");
};

export const withHierarchyLock = async <T>(
  ownerId: string,
  operation: (hierarchy: Hierarchy) => Promise<T>
) =>
  await collectionDatabase().transaction(async (tx) => {
    await lockCollectionHierarchy(tx, ownerId);
    return await operation({ tx, ownerId });
  });

export const findSibling = async (
  { tx, ownerId }: Hierarchy,
  parentId: string | null,
  name: string
) => {
  const [existing] = await tx
    .select(collectionFields)
    .from(collection)
    .where(
      and(
        eq(collection.ownerId, ownerId),
        collectionParentFilter(parentId),
        eq(collection.name, name)
      )
    );
  return existing;
};

export const insertCollection = async (
  { tx, ownerId }: Hierarchy,
  values: Pick<
    typeof collection.$inferInsert,
    "name" | "description" | "createdByConnectionId"
  > & { parentId: string | null }
) => {
  const id = crypto.randomUUID();
  await tx.insert(collection).values({ ...values, id, ownerId });
  return { id, parentId: values.parentId, name: values.name };
};
