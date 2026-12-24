import { ORPCError } from "@orpc/server";
import { and, eq, exists, sql } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows, selectSnapshot } from "@/db/json-rows.server";
import { collection } from "@/db/schema/collections";
import { membership } from "@/db/schema/memberships";
import {
  activeItemSummarySnapshot,
  galleryPreviewSnapshot,
  itemPreviewAssetId,
  resolveItemSummaries,
} from "@/features/items/public.server";

type Database = Pick<DatabaseTransaction, "select" | "$with" | "with">;

const collectionItemSnapshot = (
  db: Database,
  ownerId: string,
  id: string,
  page: number
) =>
  activeItemSummarySnapshot(
    db,
    ownerId,
    (itemId) =>
      exists(
        db
          .select({ itemId: membership.itemId })
          .from(membership)
          .where(
            and(eq(membership.collectionId, id), eq(membership.itemId, itemId))
          )
      ),
    page
  );

export const browseCollectionItems = async (
  db: Database,
  ownerId: string,
  id: string,
  page: number
) => {
  const summary = collectionItemSnapshot(db, ownerId, id, page);
  const { entries } = await selectSnapshot(
    db,
    { entries: summary.entries },
    summary.pageRows
  );
  return resolveItemSummaries(summary, entries);
};

const collectionPreview = z.object({
  id: z.uuid(),
  itemCount: z.int().nonnegative(),
  childCount: z.int().nonnegative(),
  previewAssetIds: z.uuid().array(),
});

export const collectionOverview = z.object({
  totalItems: z.int().nonnegative(),
  // The Archived part of totalItems.
  archivedItems: z.int().nonnegative(),
  directItems: z.int().nonnegative(),
  children: collectionPreview.array(),
});

const collectionOverviewRows = (
  tx: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  id: string
) => sql`
    WITH RECURSIVE branch(id, root_id) AS (
      SELECT id, id FROM collection WHERE parent_id = ${id} AND owner_id = ${ownerId}
      UNION
      SELECT c.id, b.root_id FROM collection c JOIN branch b ON c.parent_id = b.id
        WHERE c.owner_id = ${ownerId}
    ), library_membership AS (
      SELECT m.collection_id, i.id AS item_id, i.lifecycle, i.created_at FROM membership m
      JOIN item i ON i.id = m.item_id AND i.owner_id = ${ownerId} AND i.lifecycle <> 'trashed'
      WHERE m.collection_id = ${id} OR m.collection_id IN (SELECT id FROM branch)
    ), child_stats AS (
      SELECT root_id, count(DISTINCT m.item_id)::int AS item_count
      FROM branch b LEFT JOIN library_membership m ON m.collection_id = b.id
      GROUP BY root_id
    ), direct_children AS (
      SELECT parent_id, count(*)::int AS child_count FROM collection
      WHERE owner_id = ${ownerId} AND parent_id IN (SELECT root_id FROM child_stats)
      GROUP BY parent_id
    ), preview_items AS (
      SELECT DISTINCT b.root_id, m.item_id, m.created_at
      FROM branch b JOIN library_membership m ON m.collection_id = b.id
      WHERE m.lifecycle = 'active'
    ), preview_candidates AS MATERIALIZED (
      SELECT p.root_id, p.created_at, ${itemPreviewAssetId(tx, ownerId, sql`p.item_id`)} AS id
      FROM preview_items p
    ), ranked_previews AS (
      SELECT root_id, id, max(created_at) AS created_at,
        row_number() OVER (PARTITION BY root_id ORDER BY max(created_at) DESC, id) AS rank
      FROM preview_candidates WHERE id IS NOT NULL GROUP BY root_id, id
    ), child_previews AS (
      SELECT root_id, array_agg(id ORDER BY rank) AS ids
      FROM ranked_previews WHERE rank <= 3 GROUP BY root_id
    )
    SELECT
      (SELECT count(DISTINCT item_id)::int FROM library_membership) AS "totalItems",
      (SELECT count(DISTINCT item_id)::int FROM library_membership WHERE lifecycle = 'archived') AS "archivedItems",
      (SELECT count(*)::int FROM library_membership WHERE collection_id = ${id} AND lifecycle = 'active') AS "directItems",
      coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', s.root_id, 'itemCount', s.item_count, 'childCount', coalesce(d.child_count, 0),
        'previewAssetIds', coalesce(previews.ids, ARRAY[]::uuid[])
      ) ORDER BY s.item_count DESC, child.name, s.root_id)
      FROM child_stats s
      JOIN collection child ON child.id = s.root_id
      LEFT JOIN direct_children d ON d.parent_id = s.root_id
      LEFT JOIN child_previews previews ON previews.root_id = s.root_id), '[]'::jsonb) AS children
  `;

export const readCollectionItems = async (
  db: Database,
  ownerId: string,
  id: string,
  page: number
) => {
  const summary = collectionItemSnapshot(db, ownerId, id, page);
  const current = db
    .select({ defaultView: collection.defaultView })
    .from(collection)
    .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
  const snapshot = await selectSnapshot(
    db,
    {
      entries: summary.entries,
      current: jsonRows(current, { defaultView: collection.defaultView }),
      gallery: galleryPreviewSnapshot(db, ownerId, summary.ids, true),
      overview: jsonRows(collectionOverviewRows(db, ownerId, id)),
    },
    summary.pageRows
  );
  const [view] = snapshot.current;
  if (!view) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  return {
    ...resolveItemSummaries(summary, snapshot.entries),
    ...view,
    gallery: snapshot.gallery,
    overview: collectionOverview.parse(snapshot.overview[0]),
  };
};
