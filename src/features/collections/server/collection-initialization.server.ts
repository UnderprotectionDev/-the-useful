import { eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection, collectionInitialization } from "@/db/schema/collections";

import { withHierarchyLock } from "./collection-hierarchy.server";
import { collectionDatabase } from "./collection-lookup.server";

const initialNames = ["Design", "Engineering", "Product", "AI & Workflows"];

export const initializeSpaces = async (
  tx: DatabaseTransaction,
  ownerId: string
) => {
  const initialized = await tx
    .insert(collectionInitialization)
    .values({ ownerId })
    .onConflictDoNothing()
    .returning();
  if (initialized.length) {
    await tx.insert(collection).values(
      initialNames.map((name) => ({
        id: crypto.randomUUID(),
        ownerId,
        name,
      }))
    );
  }
};

// Reads take the write lock only until the initial Spaces exist.
export const ensureInitialSpaces = async (ownerId: string) => {
  const db = collectionDatabase();
  const [initialized] = await db
    .select()
    .from(collectionInitialization)
    .where(eq(collectionInitialization.ownerId, ownerId));
  if (!initialized) {
    await withHierarchyLock(ownerId, async ({ tx }) => {
      await initializeSpaces(tx, ownerId);
    });
  }
};
