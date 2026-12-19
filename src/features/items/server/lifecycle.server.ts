import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { trashedMembershipRemoval } from "@/db/schema/memberships";
import { membershipReferences } from "@/features/collections/public.server";
import { itemSummary, trashedItemSummary } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { lockItem, recordOwnerItemChange } from "./item-record.server";
import {
  listItemSummaries,
  readGalleryItemPreviews,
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
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const entries = await listItemSummaries(tx, ownerId, "trashed");
        if (entries.length === 0) {
          return [];
        }
        const ids = entries.map(({ id }) => id);
        const memberships = await membershipReferences(tx, ownerId, ids);
        const previews = await readGalleryItemPreviews(tx, ownerId, ids);
        const previewById = new Map(
          previews.map((preview) => [preview.id, preview])
        );
        return trashedItemSummary.array().parse(
          entries.map(({ updatedAt, ...entry }) => ({
            ...entry,
            // Trashed Items are read-only. Their last owner change moved them here.
            movedAt: updatedAt?.toISOString() ?? null,
            memberships: memberships.get(entry.id) ?? [],
            preview: previewById.get(entry.id),
          }))
        );
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  });
