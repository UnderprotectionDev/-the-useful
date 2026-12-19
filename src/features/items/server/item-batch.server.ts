import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { trashedMembershipRemoval } from "@/db/schema/memberships";
import {
  addTagsInput,
  itemBatchInput,
  itemBatchResult,
  itemTagLimit,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import type { ItemVisibility } from "./item-record.server";
import { lockItems, recordOwnerItemChanges } from "./item-record.server";

const database = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};

// The same Lifecycle transition for every selected Item, all or nothing.
const batchLifecycleTransition = (
  visibility: ItemVisibility,
  changes: Pick<
    PgUpdateSetSource<typeof item>,
    "lifecycle" | "previousLifecycle"
  >
) =>
  ownerProcedure
    .input(itemBatchInput)
    .output(itemBatchResult)
    .handler(async ({ input: { ids }, context }) => {
      const ownerId = context.owner.id;
      await database().transaction(async (tx) => {
        await lockItems(tx, ownerId, ids, visibility);
        await tx
          .update(item)
          .set(changes)
          .where(and(eq(item.ownerId, ownerId), inArray(item.id, ids)));
        if (visibility === "trash") {
          await tx
            .delete(trashedMembershipRemoval)
            .where(inArray(trashedMembershipRemoval.itemId, ids));
        }
        await recordOwnerItemChanges(tx, ownerId, ids);
      });
      return { ids };
    });

export const trashMany = batchLifecycleTransition("library", {
  lifecycle: "trashed",
  previousLifecycle: sql`${item.lifecycle}`,
});

export const restoreMany = batchLifecycleTransition("trash", {
  lifecycle: sql`${item.previousLifecycle}`,
  previousLifecycle: null,
});

// Adds Tags to every selected Item; existing Tags and their order stay.
export const addTags = ownerProcedure
  .input(addTagsInput)
  .output(itemBatchResult)
  .handler(async ({ input: { ids, tags }, context }) => {
    const ownerId = context.owner.id;
    return await database().transaction(async (tx) => {
      await lockItems(tx, ownerId, ids, "library");
      const current = await tx
        .select({ id: item.id, tags: item.tags })
        .from(item)
        .where(and(eq(item.ownerId, ownerId), inArray(item.id, ids)));
      const changed = current.flatMap((entry) => {
        const merged = [...new Set([...entry.tags, ...tags])];
        return merged.length === entry.tags.length
          ? []
          : [{ id: entry.id, merged }];
      });
      if (changed.some(({ merged }) => merged.length > itemTagLimit)) {
        throw new ORPCError("BAD_REQUEST", {
          message: `An Item can have at most ${itemTagLimit} Tags.`,
        });
      }
      await Promise.all(
        changed.map(
          async ({ id, merged }) =>
            await tx
              .update(item)
              .set({ tags: merged })
              .where(and(eq(item.ownerId, ownerId), eq(item.id, id)))
        )
      );
      const changedIds = changed.map(({ id }) => id);
      await recordOwnerItemChanges(tx, ownerId, changedIds);
      return { ids: changedIds };
    });
  });
