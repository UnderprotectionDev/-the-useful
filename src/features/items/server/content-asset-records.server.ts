import { and, eq, inArray } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { itemAsset, itemRetainedAsset } from "@/db/schema/items";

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
