import { and, eq, exists, sql } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction } from "@/db/client.server";
import { membership } from "@/db/schema/memberships";
import {
  browseActiveItemSummaries,
  itemPreviewAssetId,
  readGalleryItemPreviews,
} from "@/features/items/public.server";

export const browseCollectionItems = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string,
  page: number
) => {
  const result = await browseActiveItemSummaries(
    tx,
    ownerId,
    (itemId) =>
      exists(
        tx
          .select({ itemId: membership.itemId })
          .from(membership)
          .where(
            and(eq(membership.collectionId, id), eq(membership.itemId, itemId))
          )
      ),
    page
  );
  const gallery = await readGalleryItemPreviews(
    tx,
    ownerId,
    result.items.map((entry) => entry.id),
    true
  );
  return { ...result, gallery };
};

const collectionPreview = z.object({
  id: z.uuid(),
  itemCount: z.int().nonnegative(),
  childCount: z.int().nonnegative(),
  previewAssetIds: z.uuid().array(),
});

export const collectionOverview = z.object({
  totalItems: z.int().nonnegative(),
  directItems: z.int().nonnegative(),
  children: collectionPreview.array(),
});

export const readCollectionOverview = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string
) => {
  const [result] = await tx.execute(sql`
    WITH RECURSIVE branch(id, root_id) AS (
      SELECT id, id FROM collection WHERE parent_id = ${id} AND owner_id = ${ownerId}
      UNION
      SELECT c.id, b.root_id FROM collection c JOIN branch b ON c.parent_id = b.id
        WHERE c.owner_id = ${ownerId}
    ), library_membership AS (
      SELECT m.collection_id, i.id AS item_id, i.lifecycle FROM membership m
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
    )
    SELECT
      (SELECT count(DISTINCT item_id)::int FROM library_membership) AS "totalItems",
      (SELECT count(*)::int FROM library_membership WHERE collection_id = ${id} AND lifecycle = 'active') AS "directItems",
      coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', s.root_id, 'itemCount', s.item_count, 'childCount', coalesce(d.child_count, 0),
        'previewAssetIds', coalesce(previews.ids, ARRAY[]::uuid[])
      ) ORDER BY s.item_count DESC, child.name, s.root_id)
      FROM child_stats s
      JOIN collection child ON child.id = s.root_id
      LEFT JOIN direct_children d ON d.parent_id = s.root_id
      LEFT JOIN LATERAL (
        SELECT array_agg(preview.id ORDER BY preview.created_at DESC, preview.id) AS ids
        FROM (
          SELECT candidate.id, max(candidate.created_at) AS created_at
          FROM (
            SELECT DISTINCT item.created_at, ${itemPreviewAssetId(tx, ownerId)} AS id
            FROM branch b JOIN library_membership m ON m.collection_id = b.id
            JOIN item ON item.id = m.item_id
            WHERE b.root_id = s.root_id AND m.lifecycle = 'active'
          ) candidate WHERE candidate.id IS NOT NULL
          GROUP BY candidate.id
          ORDER BY created_at DESC, candidate.id
          LIMIT 3
        ) preview
      ) previews ON true), '[]'::jsonb) AS children
  `);
  return collectionOverview.parse(result);
};
