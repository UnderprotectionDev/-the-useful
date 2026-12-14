import { and, eq, inArray, notExists, or } from "drizzle-orm";

import type { DatabaseTransaction, getDatabase } from "@/db/client.server";
import { asset, pendingAssetDeletion } from "@/db/schema/assets";
import { itemAsset, itemRetainedAsset } from "@/db/schema/items";
import { logger } from "@/server/logger.server";
import { removeStoredFile } from "@/server/storage/storage.server";

type Database = NonNullable<ReturnType<typeof getDatabase>>;

export const lockItemAssets = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string
) => {
  // Lock candidate asset rows in a deterministic order before dropping any
  // reference. Concurrent FK insertions and other permanent deletes then
  // cannot slip between the reference check and metadata deletion.
  const candidates = await tx
    .select({ id: asset.id })
    .from(asset)
    .where(
      and(
        eq(asset.ownerId, ownerId),
        or(
          inArray(
            asset.id,
            tx
              .select({ id: itemAsset.assetId })
              .from(itemAsset)
              .where(eq(itemAsset.itemId, id))
          ),
          inArray(
            asset.id,
            tx
              .select({ id: itemRetainedAsset.assetId })
              .from(itemRetainedAsset)
              .where(eq(itemRetainedAsset.itemId, id))
          )
        )
      )
    )
    .orderBy(asset.id)
    .for("update");
  return candidates.map((candidate) => candidate.id);
};

export const queueUnreferencedAssets = async (
  tx: DatabaseTransaction,
  ownerId: string,
  candidates: string[]
) => {
  if (candidates.length === 0) {
    return [];
  }
  // In a new READ COMMITTED statement, after cascades, observe references
  // committed by any previous locker. The FK remains the final guard.
  const deleted = await tx
    .delete(asset)
    .where(
      and(
        eq(asset.ownerId, ownerId),
        inArray(asset.id, candidates),
        notExists(
          tx
            .select({ id: itemAsset.itemId })
            .from(itemAsset)
            .where(eq(itemAsset.assetId, asset.id))
        ),
        notExists(
          tx
            .select({ id: itemRetainedAsset.itemId })
            .from(itemRetainedAsset)
            .where(eq(itemRetainedAsset.assetId, asset.id))
        )
      )
    )
    .returning({ assetId: asset.id });
  const assetIds = deleted.map(({ assetId }) => assetId);
  await queueAssetDeletions(tx, ownerId, assetIds);
  return assetIds;
};

export const queueAssetDeletions = async (
  tx: DatabaseTransaction,
  ownerId: string,
  assetIds: string[]
) => {
  if (assetIds.length > 0) {
    await tx
      .insert(pendingAssetDeletion)
      .values(assetIds.map((assetId) => ({ assetId, ownerId })));
  }
};

export const pendingAssetDeletions = async (db: Database, ownerId: string) =>
  await db
    .select({ assetId: pendingAssetDeletion.assetId })
    .from(pendingAssetDeletion)
    .where(eq(pendingAssetDeletion.ownerId, ownerId));

export const cleanUpAssets = async (
  db: Database,
  ownerId: string,
  assetIds: string[]
) => {
  const results = await Promise.all(
    assetIds.map(async (assetId) => {
      try {
        // DELETE is idempotent. If the process stops after R2 succeeds but
        // before this row is removed, a later retry safely repeats it.
        await removeStoredFile(assetId);
        await db
          .delete(pendingAssetDeletion)
          .where(
            and(
              eq(pendingAssetDeletion.ownerId, ownerId),
              eq(pendingAssetDeletion.assetId, assetId)
            )
          );
        return true;
      } catch {
        logger.error({ assetId }, "Pending permanent asset deletion");
        return false;
      }
    })
  );
  return { pending: results.filter((removed) => !removed).length };
};
