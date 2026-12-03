import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { itemSummary, trashedItemSummary } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { lockItem, touchItem } from "./item-record.server";
import { listItemSummaries } from "./item-summary.server";

export const archive = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .handler(async ({ input: { id }, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    await db.transaction(async (tx) => {
      await lockItem(tx, ownerId, id);
      const [updated] = await tx
        .update(item)
        .set({ lifecycle: "archived" })
        .where(
          and(
            eq(item.id, id),
            eq(item.ownerId, ownerId),
            eq(item.lifecycle, "active")
          )
        )
        .returning({ id: item.id });
      if (!updated) {
        throw new ORPCError("CONFLICT", {
          message: "Only Active Items can be archived.",
        });
      }
      await touchItem(tx, ownerId, id);
    });
  });

export const archived = ownerProcedure
  .output(z.array(itemSummary))
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return await listItemSummaries(db, context.owner.id, "archived");
  });

export const trash = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .handler(async ({ input: { id }, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    await db.transaction(async (tx) => {
      await lockItem(tx, ownerId, id);
      const [updated] = await tx
        .update(item)
        .set({
          lifecycle: "trashed",
          previousLifecycle: sql`${item.lifecycle}`,
        })
        .where(
          and(
            eq(item.id, id),
            eq(item.ownerId, ownerId),
            inArray(item.lifecycle, ["active", "archived"])
          )
        )
        .returning({ id: item.id });
      if (!updated) {
        throw new ORPCError("CONFLICT", {
          message: "Only Active or Archived Items can be moved to Trash.",
        });
      }
      await touchItem(tx, ownerId, id);
    });
  });

export const trashed = ownerProcedure
  .output(z.array(trashedItemSummary))
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return trashedItemSummary
      .array()
      .parse(await listItemSummaries(db, context.owner.id, "trashed"));
  });
