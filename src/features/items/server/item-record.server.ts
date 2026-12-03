import { ORPCError } from "@orpc/server";
import { and, eq, ne, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";

// Library covers Active and Archived Items; Trash covers Trashed Items.
export type ItemVisibility = "library" | "trash";

export const visibleIn = (visibility: ItemVisibility) =>
  visibility === "trash"
    ? eq(item.lifecycle, "trashed")
    : ne(item.lifecycle, "trashed");

export const lockItem = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string,
  visibility?: ItemVisibility
) => {
  const [entry] = await tx
    .select({ id: item.id })
    .from(item)
    .where(
      and(
        eq(item.id, itemId),
        eq(item.ownerId, ownerId),
        visibility === undefined ? undefined : visibleIn(visibility)
      )
    )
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
