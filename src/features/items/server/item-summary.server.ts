import { and, desc, eq, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset } from "@/db/schema/items";
import { validatedImageAssetFilter } from "@/features/assets/public.server";

const discoveryScope = (
  ownerId: string,
  lifecycle: typeof item.$inferSelect.lifecycle,
  scope?: (itemId: SQLWrapper) => SQL
) =>
  and(
    eq(item.ownerId, ownerId),
    eq(item.lifecycle, lifecycle),
    scope?.(item.id)
  );

const discoveryOrder = [desc(item.createdAt), desc(item.id)];
const serializeSummary = <T extends { createdAt: Date }>({
  createdAt,
  ...entry
}: T) => ({ ...entry, createdAt: createdAt.toISOString() });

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
    .where(discoveryScope(ownerId, lifecycle, scope))
    .orderBy(...discoveryOrder);
  return entries.map(serializeSummary);
};

export const listActiveItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: (itemId: SQLWrapper) => SQL
) => await listItemSummaries(db, ownerId, "active", scope);

// Only the selected page's lightweight fields and one private image reference
// are returned. The Item owner retains responsibility for Active discovery.
// Correlated with the outer Item row.
export const itemPreviewAssetId = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string
) =>
  sql<string | null>`(${db
    .select({ id: asset.id })
    .from(itemAsset)
    .innerJoin(asset, eq(asset.id, itemAsset.assetId))
    .where(
      and(
        eq(itemAsset.itemId, item.id),
        eq(asset.ownerId, ownerId),
        validatedImageAssetFilter
      )
    )
    .orderBy(asset.id)
    .limit(1)})`;

export const browseActiveItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: ((itemId: SQLWrapper) => SQL) | undefined,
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
      previewAssetId: itemPreviewAssetId(db, ownerId),
    })
    .from(item)
    .where(discoveryScope(ownerId, "active", scope))
    .orderBy(...discoveryOrder)
    .limit(pageSize + 1)
    .offset(page * pageSize);
  return {
    items: entries.slice(0, pageSize).map(serializeSummary),
    hasNext: entries.length > pageSize,
  };
};
