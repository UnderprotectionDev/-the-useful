import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { item } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  collectionItemsInput,
  collectionId,
  itemMoveResult,
  itemSelectionLimit,
  moveItemsInput,
} from "@/features/collections/schemas";
import {
  lockItems,
  recordOwnerItemChanges,
} from "@/features/items/public.server";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import type { Hierarchy } from "./collection-hierarchy.server";
import { withHierarchyLock } from "./collection-hierarchy.server";
import {
  collectionDatabase as database,
  requireCollection,
} from "./collection-lookup.server";
import {
  addCollectionMemberships,
  removeCollectionMemberships,
} from "./memberships.server";

interface MembershipChange {
  add?: {
    collectionId: string;
    items: { itemId: string; addedAt?: Date }[];
  };
  remove?: { collectionId: string; itemIds: string[] };
}

// One atomic Membership change for many Items: every Item and Collection must
// belong to the owner, or nothing changes. Items keep their Lifecycle; an
// Active Item left without Memberships is in Inbox again.
const changeMemberships = async (
  hierarchy: Hierarchy,
  { add, remove }: MembershipChange
) => {
  const { tx, ownerId } = hierarchy;
  await Promise.all(
    [add, remove].map(async (target) => {
      if (target) {
        await requireCollection(hierarchy, target.collectionId);
      }
    })
  );
  await lockItems(
    tx,
    ownerId,
    [
      ...new Set([
        ...(add?.items ?? []).map(({ itemId }) => itemId),
        ...(remove?.itemIds ?? []),
      ]),
    ],
    "library"
  );
  const added = add
    ? await addCollectionMemberships(tx, add.collectionId, add.items)
    : [];
  const removed = remove
    ? await removeCollectionMemberships(tx, remove.collectionId, remove.itemIds)
    : [];
  await recordOwnerItemChanges(tx, ownerId, [
    ...new Set([...added, ...removed.map(({ itemId }) => itemId)]),
  ]);
  return { added, removed };
};

export const collectionItems = {
  // Every direct Active Item, so a selection can cover the whole Collection
  // and not only the loaded page.
  itemIds: ownerProcedure
    .input(z.object({ id: collectionId }))
    .output(z.uuid().array())
    .handler(async ({ context, input }) => {
      const ownerId = context.owner.id;
      return await database().transaction(async (tx) => {
        await requireCollection({ tx, ownerId }, input.id);
        const rows = await tx
          .select({ id: item.id })
          .from(membership)
          .innerJoin(item, eq(item.id, membership.itemId))
          .where(
            and(
              eq(membership.collectionId, input.id),
              eq(item.ownerId, ownerId),
              eq(item.lifecycle, "active")
            )
          )
          .orderBy(desc(item.createdAt), desc(item.id))
          .limit(itemSelectionLimit);
        return rows.map(({ id }) => id);
      });
    }),
  addItems: ownerProcedure
    .input(collectionItemsInput)
    .output(z.object({ added: z.uuid().array() }))
    .handler(async ({ context, input }) => {
      const { added } = await withHierarchyLock(
        context.owner.id,
        async (hierarchy) =>
          await changeMemberships(hierarchy, {
            add: {
              collectionId: input.collectionId,
              items: input.itemIds.map((itemId) => ({ itemId })),
            },
          })
      );
      return { added };
    }),
  // Undo of addItems: takes the Items it reported out of that Collection.
  removeItems: ownerProcedure
    .input(collectionItemsInput)
    .output(z.object({ removed: z.uuid().array() }))
    .handler(async ({ context, input }) => {
      const { removed } = await withHierarchyLock(
        context.owner.id,
        async (hierarchy) =>
          await changeMemberships(hierarchy, { remove: input })
      );
      return { removed: removed.map(({ itemId }) => itemId) };
    }),
  // Move = add the target Membership and remove the one being viewed; other
  // Memberships stay.
  moveItems: ownerProcedure
    .input(moveItemsInput)
    .output(itemMoveResult)
    .handler(
      async ({
        context,
        input: { itemIds, fromCollectionId, toCollectionId },
      }) => {
        const result = await withHierarchyLock(
          context.owner.id,
          async (hierarchy) =>
            await changeMemberships(hierarchy, {
              add: {
                collectionId: toCollectionId,
                items: itemIds.map((itemId) => ({ itemId })),
              },
              remove: { collectionId: fromCollectionId, itemIds },
            })
        );
        return { fromCollectionId, toCollectionId, ...result };
      }
    ),
  // Reverts exactly the Memberships a move changed.
  undoMoveItems: ownerProcedure
    .input(itemMoveResult)
    .handler(
      async ({
        context,
        input: { fromCollectionId, toCollectionId, added, removed },
      }) => {
        await withHierarchyLock(
          context.owner.id,
          async (hierarchy) =>
            await changeMemberships(hierarchy, {
              add: { collectionId: fromCollectionId, items: removed },
              remove: { collectionId: toCollectionId, itemIds: added },
            })
        );
      }
    ),
};
