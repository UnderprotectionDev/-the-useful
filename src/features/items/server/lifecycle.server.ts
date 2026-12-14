import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { itemSummary, trashedItemSummary } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { lockItem, recordOwnerItemChange } from "./item-record.server";
import { listItemSummaries } from "./item-summary.server";

const lifecycleTransition = (
  from: (typeof item.$inferSelect.lifecycle)[],
  changes: Pick<
    PgUpdateSetSource<typeof item>,
    "lifecycle" | "previousLifecycle"
  >,
  conflictMessage: string
) =>
  ownerProcedure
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
          .set(changes)
          .where(
            and(
              eq(item.id, id),
              eq(item.ownerId, ownerId),
              inArray(item.lifecycle, from)
            )
          )
          .returning({ id: item.id });
        if (!updated) {
          throw new ORPCError("CONFLICT", {
            message: conflictMessage,
          });
        }
        await recordOwnerItemChange(tx, ownerId, id);
      });
    });

export const archive = lifecycleTransition(
  ["active"],
  { lifecycle: "archived" },
  "Only Active Items can be archived."
);

export const unarchive = lifecycleTransition(
  ["archived"],
  { lifecycle: "active" },
  "Only Archived Items can be unarchived."
);

export const archived = ownerProcedure
  .output(z.array(itemSummary))
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return await listItemSummaries(db, context.owner.id, "archived");
  });

export const trash = lifecycleTransition(
  ["active", "archived"],
  { lifecycle: "trashed", previousLifecycle: sql`${item.lifecycle}` },
  "Only Active or Archived Items can be moved to Trash."
);

export const restore = lifecycleTransition(
  ["trashed"],
  { lifecycle: sql`${item.previousLifecycle}`, previousLifecycle: null },
  "Only Trashed Items can be restored."
);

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
