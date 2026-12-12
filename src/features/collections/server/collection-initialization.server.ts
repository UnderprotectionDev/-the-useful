import { eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { user } from "@/db/schema/auth";
import { collection, collectionInitialization } from "@/db/schema/collections";

import { collectionDatabase } from "./collection-lookup.server";

const initialNames = ["Design", "Engineering", "Product", "AI & Workflows"];

// Serialize hierarchy writes per owner, including first-time initialization.
export const lockAndInitialize = async (
  tx: DatabaseTransaction,
  ownerId: string
) => {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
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
    await db.transaction(async (tx) => {
      await lockAndInitialize(tx, ownerId);
    });
  }
};
