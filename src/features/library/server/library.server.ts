import { ORPCError } from "@orpc/server";
import { and, count, eq, ne, not, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  membershipReferences,
  withoutMembership,
} from "@/features/collections/public.server";
import type { MembershipReference } from "@/features/collections/schemas";
import {
  browseActiveItemSummaries,
  readGalleryItemPreviews,
} from "@/features/items/public.server";
import {
  allItemPage,
  browseItemPage,
  galleryItemPreview,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

export const library = ownerProcedure.handler(({ context }) => ({
  id: context.owner.id,
}));

const spaceOverview = z.object({
  id: z.uuid(),
  collections: z.int().nonnegative(),
  items: z.int().nonnegative(),
});

export const libraryHome = ownerProcedure
  // The Palette offers recent Items without the Deprecated ones Home labels.
  .input(z.object({ currentOnly: z.boolean() }).optional())
  .output(
    z.object({
      itemCount: z.int().nonnegative(),
      inboxCount: z.int().nonnegative(),
      asOf: z.iso.datetime(),
      spaces: spaceOverview.array(),
      inbox: browseItemPage.shape.items,
      recent: allItemPage.shape.items,
      gallery: galleryItemPreview.array(),
    })
  )
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const unfiled = withoutMembership(tx, item.id);
        const filed = tx
          .selectDistinct({ itemId: membership.itemId })
          .from(membership)
          .as("filed_items");
        const [counts, spaces, inbox, recent] = await Promise.all([
          tx
            .select({
              itemCount: count(),
              inboxCount: sql<number>`count(*) FILTER (WHERE ${filed.itemId} IS NULL)::int`,
            })
            .from(item)
            .leftJoin(filed, eq(filed.itemId, item.id))
            .where(
              and(eq(item.ownerId, ownerId), eq(item.lifecycle, "active"))
            ),
          tx.execute(sql`
        WITH RECURSIVE space_tree(id, root_id) AS (
          SELECT id, id FROM collection WHERE owner_id = ${ownerId} AND parent_id IS NULL
          UNION ALL
          SELECT c.id, t.root_id FROM collection c JOIN space_tree t ON c.parent_id = t.id
          WHERE c.owner_id = ${ownerId}
        )
        SELECT t.root_id AS id,
          count(DISTINCT t.id) FILTER (WHERE t.id <> t.root_id)::int AS collections,
          count(DISTINCT i.id)::int AS items
        FROM space_tree t
        LEFT JOIN membership m ON m.collection_id = t.id
        LEFT JOIN item i ON i.id = m.item_id AND i.owner_id = ${ownerId} AND i.lifecycle <> 'trashed'
        GROUP BY t.root_id
      `),
          browseActiveItemSummaries(tx, ownerId, () => unfiled, 0, 5),
          browseActiveItemSummaries(
            tx,
            ownerId,
            () =>
              input?.currentOnly === true
                ? sql`${not(unfiled)} AND ${ne(item.validity, "deprecated")}`
                : not(unfiled),
            0,
            5
          ),
        ]);
        const recentIds = recent.items.map(({ id }) => id);
        const [gallery, paths] = await Promise.all([
          readGalleryItemPreviews(tx, ownerId, [
            ...inbox.items.map(({ id }) => id),
            ...recentIds,
          ]),
          recentIds.length === 0
            ? new Map<string, MembershipReference[]>()
            : membershipReferences(tx, ownerId, recentIds),
        ]);
        return {
          itemCount: counts[0]?.itemCount ?? 0,
          inboxCount: counts[0]?.inboxCount ?? 0,
          asOf: new Date().toISOString(),
          spaces: spaceOverview.array().parse(spaces),
          inbox: inbox.items,
          recent: recent.items.map((entry) => ({
            ...entry,
            memberships: paths.get(entry.id) ?? [],
          })),
          gallery,
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  });
