import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { membershipReferences } from "@/features/collections/public.server";
import {
  openItemsInput,
  pinnedItem,
  setItemPinnedInput,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

const database = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};

// Navigation entries with the path of each Item's first Membership. Trashed
// Items leave the bar until restored.
const readNavigationItems = async (ownerId: string, condition: SQL) =>
  await database().transaction(
    async (tx) => {
      const rows = await tx
        .select({ id: item.id, title: item.title, itemType: item.itemType })
        .from(item)
        .where(
          and(
            eq(item.ownerId, ownerId),
            condition,
            ne(item.lifecycle, "trashed")
          )
        )
        .orderBy(asc(item.createdAt), asc(item.id));
      if (rows.length === 0) {
        return [];
      }
      const paths = await membershipReferences(
        tx,
        ownerId,
        rows.map(({ id }) => id)
      );
      return rows.map((row) => ({
        ...row,
        path: paths.get(row.id)?.[0]?.path ?? null,
      }));
    },
    { isolationLevel: "repeatable read" }
  );

// Pins are an owner navigation preference: they neither advance the Item
// Revision nor close Agent edits.
export const listPinned = ownerProcedure
  .output(pinnedItem.array())
  .handler(
    async ({ context }) =>
      await readNavigationItems(context.owner.id, eq(item.pinned, true))
  );

export const listOpen = ownerProcedure
  .input(openItemsInput)
  .output(pinnedItem.array())
  .handler(
    async ({ context, input }) =>
      await readNavigationItems(context.owner.id, inArray(item.id, input.ids))
  );

export const setPinned = ownerProcedure
  .input(setItemPinnedInput)
  .output(setItemPinnedInput)
  .handler(async ({ context, input }) => {
    const [saved] = await database()
      .update(item)
      .set({ pinned: input.pinned })
      .where(
        and(
          eq(item.id, input.id),
          eq(item.ownerId, context.owner.id),
          ne(item.lifecycle, "trashed")
        )
      )
      .returning({ id: item.id, pinned: item.pinned });
    if (!saved) {
      throw new ORPCError("NOT_FOUND", { message: "Item not found." });
    }
    return saved;
  });
