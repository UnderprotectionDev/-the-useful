import { and, desc, eq, isNotNull, like, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset } from "@/db/schema/items";

export const listItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  lifecycle: typeof item.$inferSelect.lifecycle,
  scope?: (itemId: SQLWrapper) => SQL
) => {
  const entries = await db
    .select({
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      description: item.description,
      createdAt: item.createdAt,
      previousLifecycle: item.previousLifecycle,
    })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        eq(item.lifecycle, lifecycle),
        scope?.(item.id)
      )
    )
    .orderBy(desc(item.createdAt), desc(item.id));
  return entries.map(({ createdAt, ...entry }) => ({
    ...entry,
    createdAt: createdAt.toISOString(),
  }));
};

export const listActiveItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: (itemId: SQLWrapper) => SQL
) => await listItemSummaries(db, ownerId, "active", scope);

// Only the selected page's lightweight fields and one private image reference
// are returned. The Item owner retains responsibility for Active discovery.
export const browseActiveItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: (itemId: SQLWrapper) => SQL,
  page: number
) => {
  const pageSize = 24;
  const entries = await db
    .select({
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      description: sql<string | null>`left(${item.description}, 500)`,
      createdAt: item.createdAt,
      validity: item.validity,
      previewAssetId: sql<string | null>`(${db
        .select({ id: asset.id })
        .from(itemAsset)
        .innerJoin(asset, eq(asset.id, itemAsset.assetId))
        .where(
          and(
            eq(itemAsset.itemId, item.id),
            eq(asset.ownerId, ownerId),
            like(asset.mediaType, "image/%"),
            isNotNull(asset.width),
            isNotNull(asset.height)
          )
        )
        .orderBy(asset.id)
        .limit(1)})`,
    })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        eq(item.lifecycle, "active"),
        scope(item.id)
      )
    )
    .orderBy(desc(item.createdAt), desc(item.id))
    .limit(pageSize + 1)
    .offset(page * pageSize);
  return {
    items: entries.slice(0, pageSize).map(({ createdAt, ...entry }) => ({
      ...entry,
      createdAt: createdAt.toISOString(),
    })),
    hasNext: entries.length > pageSize,
  };
};
