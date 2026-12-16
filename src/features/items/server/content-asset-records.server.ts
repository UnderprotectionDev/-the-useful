import { and, eq, inArray } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset, itemRetainedAsset } from "@/db/schema/items";

import { visibleIn } from "./item-record.server";

export const findCurrentItemAsset = async (
  ownerId: string,
  itemId: string,
  assetId: string,
  tx?: DatabaseTransaction
) => {
  const db = tx ?? getDatabase();
  if (!db) {
    throw new Error("Library database is unavailable.");
  }
  const [entry] = await db
    .select({
      id: asset.id,
      itemId: item.id,
      filename: asset.filename,
      mediaType: asset.mediaType,
      width: asset.width,
      height: asset.height,
    })
    .from(itemAsset)
    .innerJoin(item, eq(item.id, itemAsset.itemId))
    .innerJoin(asset, eq(asset.id, itemAsset.assetId))
    .where(
      and(
        eq(item.id, itemId),
        eq(item.ownerId, ownerId),
        visibleIn("library"),
        eq(asset.id, assetId),
        eq(asset.ownerId, ownerId)
      )
    );
  return entry;
};

export const currentItemAssets = async (
  tx: DatabaseTransaction,
  id: string
) => {
  const current = await tx
    .select({ assetId: itemAsset.assetId })
    .from(itemAsset)
    .where(eq(itemAsset.itemId, id));
  return current.map(({ assetId }) => assetId);
};

export const replaceItemAssets = async (
  tx: DatabaseTransaction,
  itemId: string,
  current: string[],
  next: string[]
) => {
  await tx.delete(itemAsset).where(eq(itemAsset.itemId, itemId));
  const removed = current.filter((assetId) => !next.includes(assetId));
  if (removed.length > 0) {
    await tx
      .insert(itemRetainedAsset)
      .values(removed.map((assetId) => ({ itemId, assetId })))
      .onConflictDoNothing();
  }
  if (next.length > 0) {
    await tx
      .delete(itemRetainedAsset)
      .where(
        and(
          eq(itemRetainedAsset.itemId, itemId),
          inArray(itemRetainedAsset.assetId, next)
        )
      );
    await tx
      .insert(itemAsset)
      .values(next.map((assetId) => ({ itemId, assetId })));
  }
};
