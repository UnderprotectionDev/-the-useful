import { ORPCError } from "@orpc/server";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { trashedMembershipRemoval } from "@/db/schema/memberships";
import { membershipReferences } from "@/features/collections/public.server";
import {
  archivedPage,
  itemPageInput,
  trashedInput,
  trashedPage,
} from "@/features/items/schemas";
import type { TrashCounts } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { lockItem, recordOwnerItemChange } from "./item-record.server";
import {
  createdOrder,
  movedOrder,
  pageItemSummaries,
  readGalleryItemPreviews,
  summaryScope,
} from "./item-summary.server";

const lifecycleTransition = (
  from: (typeof item.$inferSelect.lifecycle)[],
  changes: Pick<
    PgUpdateSetSource<typeof item>,
    "lifecycle" | "previousLifecycle"
  >,
  conflictMessage: string
) =>
  ownerProcedure
    .input(
      z.object({
        id: z.uuid(),
        expectedRevision: z.int().nonnegative().optional(),
      })
    )
    .output(z.object({ revision: z.int().nonnegative() }))
    .handler(async ({ input: { id, expectedRevision }, context }) => {
      const db = getDatabase();
      if (!db) {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      const ownerId = context.owner.id;
      return await db.transaction(async (tx) => {
        await lockItem(tx, ownerId, id);
        const [updated] = await tx
          .update(item)
          .set(changes)
          .where(
            and(
              eq(item.id, id),
              eq(item.ownerId, ownerId),
              inArray(item.lifecycle, from),
              expectedRevision === undefined
                ? undefined
                : eq(item.revision, expectedRevision)
            )
          )
          .returning({ revision: item.revision });
        if (!updated) {
          throw new ORPCError("CONFLICT", {
            message:
              expectedRevision === undefined
                ? conflictMessage
                : "This Item changed after the action.",
          });
        }
        if (changes.previousLifecycle === null) {
          await tx
            .delete(trashedMembershipRemoval)
            .where(eq(trashedMembershipRemoval.itemId, id));
        }
        await recordOwnerItemChange(tx, ownerId, id);
        return { revision: updated.revision + 1 };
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
  .input(itemPageInput)
  .output(archivedPage)
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => ({
        ...(await pageItemSummaries(tx, ownerId, {
          lifecycle: "archived",
          page: input.page,
          order: createdOrder.newest,
        })),
        total: await tx.$count(item, summaryScope(ownerId, "archived")),
      }),
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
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

const movedSince = (unit: "day" | "week") =>
  sql<number>`count(*) FILTER (WHERE ${item.updatedAt} >= date_trunc(${sql.raw(`'${unit}'`)}, now(), 'UTC'))::int`;

// Counted by when each Item was moved, in the UTC days and Monday-based weeks
// Trash groups its rows by.
const trashCounts = async (
  tx: Pick<DatabaseTransaction, "select">,
  ownerId: string
) => {
  const rows = await tx
    .select({
      previousLifecycle: item.previousLifecycle,
      total: count(),
      today: movedSince("day"),
      week: movedSince("week"),
    })
    .from(item)
    .where(summaryScope(ownerId, "trashed"))
    .groupBy(item.previousLifecycle);
  const counts: TrashCounts = {
    active: { today: 0, week: 0, earlier: 0 },
    archived: { today: 0, week: 0, earlier: 0 },
  };
  for (const { previousLifecycle, total, today, week } of rows) {
    if (previousLifecycle !== null) {
      counts[previousLifecycle] = {
        today,
        week: week - today,
        earlier: total - week,
      };
    }
  }
  return counts;
};

export const trashed = ownerProcedure
  .input(trashedInput)
  .output(trashedPage)
  .handler(async ({ context, input: { page, was } }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const { items, hasNext } = await pageItemSummaries(tx, ownerId, {
          lifecycle: "trashed",
          scope: () =>
            was === undefined ? undefined : eq(item.previousLifecycle, was),
          page,
          order: movedOrder,
        });
        const ids = items.map(({ id }) => id);
        const memberships = await membershipReferences(tx, ownerId, ids);
        const previews = await readGalleryItemPreviews(tx, ownerId, ids);
        const previewById = new Map(
          previews.map((preview) => [preview.id, preview])
        );
        return trashedPage.parse({
          items: items.map(({ updatedAt, ...entry }) => ({
            ...entry,
            // Trashed Items are read-only. Their last owner change moved them here.
            movedAt: updatedAt,
            memberships: memberships.get(entry.id) ?? [],
            preview: previewById.get(entry.id),
          })),
          hasNext,
          counts: await trashCounts(tx, ownerId),
        });
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  });
