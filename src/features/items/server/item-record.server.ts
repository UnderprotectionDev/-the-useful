import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";

export const lockItem = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string
) => {
  const [entry] = await tx
    .select({ id: item.id })
    .from(item)
    .where(and(eq(item.id, itemId), eq(item.ownerId, ownerId)))
    .for("update");
  if (!entry) {
    throw new ORPCError("NOT_FOUND", { message: "Item not found." });
  }
};

export const touchItem = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string
) => {
  await tx
    .update(item)
    .set({ updatedAt: sql`now()`, revision: sql`${item.revision} + 1` })
    .where(and(eq(item.id, itemId), eq(item.ownerId, ownerId)));
};
