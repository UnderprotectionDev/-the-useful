import { and, eq, inArray, lte, notExists, sql } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction, getDatabase } from "@/db/client.server";
import {
  agentUploadBatch,
  asset,
  pendingAssetDeletion,
} from "@/db/schema/assets";
import {
  itemAsset,
  itemRetainedAsset,
  itemType as itemTypeEnum,
} from "@/db/schema/items";
import { logger } from "@/server/logger.server";
import { removeStoredFile } from "@/server/storage/storage.server";

type Database = NonNullable<ReturnType<typeof getDatabase>>;

// The same current and retained references used by permanent deletion.
const fileReferences = sql`(
  SELECT item_id, asset_id FROM item_asset
  UNION
  SELECT item_id, asset_id FROM item_retained_asset
)`;

export const readSharedItemFiles = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemId: string
) => {
  const rows = await tx.execute(sql`WITH refs AS ${fileReferences}
    SELECT a.id AS "assetId", a.filename, a.media_type AS "mediaType",
      CASE WHEN a.width IS NOT NULL AND a.height IS NOT NULL THEN a.id END AS "previewAssetId",
      i.id, i.title, i.item_type AS "itemType", left(i.description, 500) AS description
    FROM refs own
    JOIN asset a ON a.id = own.asset_id AND a.owner_id = ${ownerId}
    JOIN refs peer ON peer.asset_id = a.id AND peer.item_id <> ${itemId}
    JOIN item i ON i.id = peer.item_id AND i.owner_id = ${ownerId}
    WHERE own.item_id = ${itemId}
    ORDER BY lower(a.filename), a.id, i.title, i.id`);

  const references = z
    .array(
      z.object({
        assetId: z.uuid(),
        filename: z.string(),
        mediaType: z.string().nullable(),
        previewAssetId: z.uuid().nullable(),
        id: z.uuid(),
        title: z.string(),
        itemType: z.enum(itemTypeEnum.enumValues).nullable(),
        description: z.string().nullable(),
      })
    )
    .parse(rows);
  const files = new Map<
    string,
    {
      assetId: string;
      filename: string;
      mediaType: string | null;
      previewAssetId: string | null;
      usedBy: Pick<
        (typeof references)[number],
        "id" | "title" | "itemType" | "description"
      >[];
    }
  >();
  for (const {
    assetId,
    filename,
    mediaType,
    previewAssetId,
    id,
    title,
    itemType,
    description,
  } of references) {
    const reference = { id, title, itemType, description };
    const known = files.get(assetId);
    if (known) {
      known.usedBy.push(reference);
    } else {
      files.set(assetId, {
        assetId,
        filename,
        mediaType,
        previewAssetId,
        usedBy: [reference],
      });
    }
  }
  return [...files.values()];
};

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
        inArray(
          asset.id,
          sql`(SELECT asset_id FROM ${fileReferences} AS candidates WHERE item_id = ${id})`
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
        await db.transaction(async (tx) => {
          const predicate = and(
            eq(pendingAssetDeletion.ownerId, ownerId),
            eq(pendingAssetDeletion.assetId, assetId)
          );
          const [entry] = await tx
            .select({ assetId: pendingAssetDeletion.assetId })
            .from(pendingAssetDeletion)
            .where(predicate)
            .for("update");
          if (entry) {
            // A retry can safely repeat DELETE if its database commit was interrupted.
            await removeStoredFile(entry.assetId);
            await tx.delete(pendingAssetDeletion).where(predicate);
          }
        });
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
