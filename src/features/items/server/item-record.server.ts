import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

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

export const recordOwnerItemChange = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string
) => {
  await tx
    .update(item)
    .set({
      updatedAt: sql`now()`,
      revision: sql`${item.revision} + 1`,
      agentEditLocked: true,
    })
    .where(and(eq(item.id, itemId), eq(item.ownerId, ownerId)));
};

export const closeAgentEditsForItems = async (
  tx: DatabaseTransaction,
  ownerId: string,
  affectedItemIds: SQL
) => {
  // Lock in id order, as Relationship writes do, to avoid deadlocks.
  const targets = tx
    .select({ id: item.id })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        isNotNull(item.createdByConnectionId),
        eq(item.agentEditLocked, false),
        inArray(item.id, sql`(${affectedItemIds})`)
      )
    )
    .orderBy(asc(item.id))
    .for("no key update");
  await tx
    .update(item)
    .set({ agentEditLocked: true })
    .where(inArray(item.id, targets));
};

export const checkRevision = <
  Entry extends Pick<typeof item.$inferSelect, "lifecycle" | "revision">,
>(
  entry: Entry | undefined,
  revision: number
) => {
  if (!entry || entry.lifecycle === "trashed") {
    throw new ORPCError("NOT_FOUND", { message: "Item not found." });
  }
  if (entry.revision !== revision) {
    throw new ORPCError("CONFLICT", {
      message: "Item changed in another session. Reload before editing again.",
    });
  }
  return entry;
};
