import { and, eq, inArray, lte, notExists, or, sql } from "drizzle-orm";

import type { DatabaseTransaction, getDatabase } from "@/db/client.server";
import {
  agentUploadBatch,
  asset,
  pendingAssetDeletion,
} from "@/db/schema/assets";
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

const queueAssetDeletions = async (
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

export const retireAgentUploadBatches = async (
  tx: DatabaseTransaction,
  ownerId: string,
  batches: Pick<typeof agentUploadBatch.$inferSelect, "id" | "assetIds">[]
) => {
  const assetIds = batches.flatMap((batch) => batch.assetIds);
  if (batches.length > 0) {
    await tx.delete(agentUploadBatch).where(
      inArray(
        agentUploadBatch.id,
        batches.map(({ id }) => id)
      )
    );
    await queueAssetDeletions(tx, ownerId, assetIds);
  }
  return assetIds;
};

const expiredUploadBatches = (ownerId: string) =>
  and(
    eq(agentUploadBatch.ownerId, ownerId),
    lte(agentUploadBatch.expiresAt, sql`clock_timestamp()`)
  );

export const queueExpiredAgentUploads = async (db: Database, ownerId: string) =>
  await db.transaction(async (tx) => {
    const expired = await tx
      .select({
        id: agentUploadBatch.id,
        assetIds: agentUploadBatch.assetIds,
      })
      .from(agentUploadBatch)
      .where(expiredUploadBatches(ownerId))
      .orderBy(agentUploadBatch.expiresAt, agentUploadBatch.id)
      .limit(4)
      .for("update", { skipLocked: true });
    return await retireAgentUploadBatches(tx, ownerId, expired);
  });

const pendingAssetDeletions = async (
  db: Database,
  ownerId: string,
  assetIds?: string[]
) =>
  await db
    .select({ assetId: pendingAssetDeletion.assetId })
    .from(pendingAssetDeletion)
    .where(
      and(
        eq(pendingAssetDeletion.ownerId, ownerId),
        assetIds === undefined
          ? undefined
          : inArray(pendingAssetDeletion.assetId, assetIds)
      )
    );

export const countPendingAssetCleanup = async (
  db: Database,
  ownerId: string
) => {
  const [result] = await db
    .select({
      pending: sql`(
        SELECT count(*) FROM ${pendingAssetDeletion}
        WHERE ${pendingAssetDeletion.ownerId} = ${ownerId}
      ) + coalesce(sum(cardinality(${agentUploadBatch.assetIds})), 0)`.mapWith(
        Number
      ),
    })
    .from(agentUploadBatch)
    .where(expiredUploadBatches(ownerId));
  return { pending: result?.pending ?? 0 };
};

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

export const cleanUpPendingAssets = async (
  db: Database,
  ownerId: string,
  assetIds?: string[]
) => {
  const entries = await pendingAssetDeletions(db, ownerId, assetIds);
  await cleanUpAssets(
    db,
    ownerId,
    entries.map(({ assetId }) => assetId)
  );
};

export const retryPendingAssetCleanup = async (
  db: Database,
  ownerId: string
) => {
  await queueExpiredAgentUploads(db, ownerId);
  await cleanUpPendingAssets(db, ownerId);
  return await countPendingAssetCleanup(db, ownerId);
};
