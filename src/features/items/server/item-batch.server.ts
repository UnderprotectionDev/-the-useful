import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { trashedMembershipRemoval } from "@/db/schema/memberships";
import {
  addTagsInput,
  addedTags,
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

interface ItemTags {
  id: string;
  tags: string[];
}

const readTags = async (
  tx: DatabaseTransaction,
  ownerId: string,
  ids: string[]
): Promise<ItemTags[]> => {
  await lockItems(tx, ownerId, ids, "library");
  return await tx
    .select({ id: item.id, tags: item.tags })
    .from(item)
    .where(and(eq(item.ownerId, ownerId), inArray(item.id, ids)));
};

const writeTags = async (
  tx: DatabaseTransaction,
  ownerId: string,
  changed: ItemTags[]
) => {
  await Promise.all(
    changed.map(
      async ({ id, tags }) =>
        await tx
          .update(item)
          .set({ tags })
          .where(and(eq(item.ownerId, ownerId), eq(item.id, id)))
    )
  );
  await recordOwnerItemChanges(
    tx,
    ownerId,
    changed.map(({ id }) => id)
  );
};

// Adds Tags to every selected Item; existing Tags and their order stay.
export const addTags = ownerProcedure
  .input(addTagsInput)
  .output(addedTags)
  .handler(async ({ input: { ids, tags }, context }) => {
    const ownerId = context.owner.id;
    return await database().transaction(async (tx) => {
      const current = await readTags(tx, ownerId, ids);
      const changes = current.flatMap((entry) => {
        const added = [...new Set(tags)].filter(
          (tag) => !entry.tags.includes(tag)
        );
        return added.length === 0
          ? []
          : [{ id: entry.id, added, merged: [...entry.tags, ...added] }];
      });
      if (changes.some(({ merged }) => merged.length > itemTagLimit)) {
        throw new ORPCError("BAD_REQUEST", {
          message: `An Item can have at most ${itemTagLimit} Tags.`,
        });
      }
      await writeTags(
        tx,
        ownerId,
        changes.map(({ id, merged }) => ({ id, tags: merged }))
      );
      return { added: changes.map(({ id, added }) => ({ id, tags: added })) };
    });
  });

// Takes back exactly the Tags an addTags call reported as added.
export const undoAddTags = ownerProcedure
  .input(addedTags)
  .output(itemBatchResult)
  .handler(async ({ input: { added }, context }) => {
    const ownerId = context.owner.id;
    const addedById = new Map(added.map(({ id, tags }) => [id, tags]));
    return await database().transaction(async (tx) => {
      const current = await readTags(tx, ownerId, [...addedById.keys()]);
      const changed = current.flatMap(({ id, tags }) => {
        const left = tags.filter(
          (tag) => addedById.get(id)?.includes(tag) !== true
        );
        return left.length === tags.length ? [] : [{ id, tags: left }];
      });
      await writeTags(tx, ownerId, changed);
      return { ids: changed.map(({ id }) => id) };
    });
  });
