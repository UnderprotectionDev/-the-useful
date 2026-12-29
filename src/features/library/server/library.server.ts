import { ORPCError } from "@orpc/server";
import { and, count, eq, ne, not, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { jsonRows, selectSnapshot } from "@/db/json-rows.server";
import { item } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  membershipReferenceSnapshot,
  resolveMembershipReferences,
  withoutMembership,
} from "@/features/collections/public.server";
import {
  activeItemSummarySnapshot,
  galleryPreviewSnapshot,
  groupItemSuccessors,
  itemSuccessorSnapshot,
  resolveItemSummaries,
  summarizeItemSuccessors,
} from "@/features/items/public.server";
import {
  allItemPage,
  browseItemPage,
  galleryItemPreview,
  itemSuccessorSummary,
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
      // The Palette says what supersedes a recent Item.
      recent: allItemPage.shape.items.element
        .extend(itemSuccessorSummary.shape)
        .array(),
      gallery: galleryItemPreview.array(),
    })
  )
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const unfiled = withoutMembership(db, item.id);
    const filed = db
      .selectDistinct({ itemId: membership.itemId })
      .from(membership)
      .as("filed_items");
    const countFields = {
      itemCount: count(),
      inboxCount: sql<number>`count(*) FILTER (WHERE ${filed.itemId} IS NULL)::int`,
    };
    const counts = db
      .select(countFields)
      .from(item)
      .leftJoin(filed, eq(filed.itemId, item.id))
      .where(and(eq(item.ownerId, ownerId), eq(item.lifecycle, "active")));
    const spaces = sql`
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
    `;
    const inboxPage = activeItemSummarySnapshot(
      db,
      ownerId,
      () => unfiled,
      0,
      5,
      "newest",
      "inbox_page"
    );
    const recentPage = activeItemSummarySnapshot(
      db,
      ownerId,
      () =>
        input?.currentOnly === true
          ? sql`${not(unfiled)} AND ${ne(item.validity, "deprecated")}`
          : not(unfiled),
      0,
      5,
      "newest",
      "recent_page"
    );
    const snapshot = await selectSnapshot(
      db,
      {
        counts: jsonRows(counts, countFields),
        spaces: jsonRows(spaces),
        inbox: inboxPage.entries,
        recent: recentPage.entries,
        gallery: galleryPreviewSnapshot(
          db,
          ownerId,
          sql`${inboxPage.ids} UNION ALL ${recentPage.ids}`
        ),
        successors: itemSuccessorSnapshot(db, ownerId, recentPage.ids),
        ...membershipReferenceSnapshot(db, ownerId, recentPage.ids),
      },
      inboxPage.pageRows,
      recentPage.pageRows
    );
    const paths = resolveMembershipReferences(
      snapshot.collections,
      snapshot.memberships
    );
    const successors = groupItemSuccessors(snapshot.successors);
    return {
      itemCount: snapshot.counts[0]?.itemCount ?? 0,
      inboxCount: snapshot.counts[0]?.inboxCount ?? 0,
      asOf: new Date().toISOString(),
      spaces: spaceOverview.array().parse(snapshot.spaces),
      inbox: resolveItemSummaries(inboxPage, snapshot.inbox).items,
      recent: resolveItemSummaries(recentPage, snapshot.recent).items.map(
        (entry) => ({
          ...entry,
          memberships: paths.get(entry.id) ?? [],
          ...summarizeItemSuccessors(successors.get(entry.id)),
        })
      ),
      gallery: snapshot.gallery,
    };
  });
