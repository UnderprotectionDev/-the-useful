import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import { jsonRows, selectSnapshot } from "@/db/json-rows.server";
import { item } from "@/db/schema/items";
import {
  membershipReferenceSnapshot,
  resolveMembershipReferences,
} from "@/features/collections/public.server";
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
const readNavigationItems = async (ownerId: string, condition: SQL) => {
  const db = database();
  const fields = { id: item.id, title: item.title, itemType: item.itemType };
  const rows = db.$with("navigation_items").as(
    db
      .select({ ...fields, createdAt: item.createdAt })
      .from(item)
      .where(
        and(eq(item.ownerId, ownerId), condition, ne(item.lifecycle, "trashed"))
      )
  );
  const entries = db
    .select({ id: rows.id, title: rows.title, itemType: rows.itemType })
    .from(rows)
    .orderBy(asc(rows.createdAt), asc(rows.id));
  const ids = sql`${db.select({ id: rows.id }).from(rows)}`;
  const snapshot = await selectSnapshot(
    db,
    {
      entries: jsonRows(entries, fields),
      ...membershipReferenceSnapshot(db, ownerId, ids),
    },
    rows
  );
  const paths = resolveMembershipReferences(
    snapshot.collections,
    snapshot.memberships
  );
  return snapshot.entries.map((row) => ({
    ...row,
    path: paths.get(row.id)?.[0]?.path ?? null,
  }));
};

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
