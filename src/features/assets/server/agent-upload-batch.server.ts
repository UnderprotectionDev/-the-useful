import { ORPCError } from "@orpc/server";
import { and, eq, gt, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { agentUploadBatch } from "@/db/schema/assets";
import type { UploadedAttachment } from "@/features/assets/schemas";
import { logger } from "@/server/logger.server";
import { isStorageConfigured } from "@/server/storage/storage.server";

import { stageOriginalAsset } from "./capture-asset.server";
import {
  cleanUpAssets,
  pendingAssetDeletions,
  queueExpiredAgentUploads,
  retireAgentUploadBatches,
} from "./delete-asset.server";

type UploadOwner = Pick<
  typeof agentUploadBatch.$inferSelect,
  "ownerId" | "connectionId"
>;

const batchExpiry = sql`clock_timestamp() + interval '30 minutes'`;

const lockAllocatedBatch = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string
) => {
  const [batch] = await tx
    .select({
      id: agentUploadBatch.id,
      assetIds: agentUploadBatch.assetIds,
      prepared: agentUploadBatch.prepared,
    })
    .from(agentUploadBatch)
    .where(
      and(eq(agentUploadBatch.id, id), eq(agentUploadBatch.ownerId, ownerId))
    )
    .for("update");
  return batch;
};

export const stageAgentUpload = async (
  { ownerId, connectionId }: UploadOwner,
  entries: { file: File; relativePath: string }[]
) => {
  const db = getDatabase();
  if (!(db && isStorageConfigured())) {
    return null;
  }
  const expiredAssets = await queueExpiredAgentUploads(db, ownerId);
  await cleanUpAssets(db, ownerId, expiredAssets);
  const uploadBatchId = crypto.randomUUID();
  const allocated = entries.map((entry) => ({
    ...entry,
    assetId: crypto.randomUUID(),
  }));
  const assetIds = allocated.map(({ assetId }) => assetId);
  await db.insert(agentUploadBatch).values({
    id: uploadBatchId,
    ownerId,
    connectionId,
    assetIds,
    expiresAt: batchExpiry,
  });
  let attachments: UploadedAttachment[] | null;
  try {
    attachments = await db.transaction(async (tx) => {
      const batch = await lockAllocatedBatch(tx, ownerId, uploadBatchId);
      if (!batch) {
        return null;
      }
      const prepared: UploadedAttachment[] = [];
      // Keep one inspected byte buffer in flight and settle all writes before
      // making these IDs eligible for cleanup.
      for (const { file, relativePath, assetId } of allocated) {
        const filename = relativePath.slice(relativePath.lastIndexOf("/") + 1);
        // oxlint-disable-next-line no-await-in-loop
        const stored = await stageOriginalAsset(assetId, file, filename);
        prepared.push({
          ...stored,
          relativePath,
        });
      }
      await tx
        .update(agentUploadBatch)
        .set({ prepared: { attachments: prepared }, expiresAt: batchExpiry })
        .where(eq(agentUploadBatch.id, uploadBatchId));
      return prepared;
    });
  } catch {
    logger.warn({
      operation: "agent_upload",
      code: "ASSET_PREPARATION_FAILED",
    });
    // The commit may have succeeded even if the connection reported an error.
    // Read the committed outcome under the batch lock before retiring any IDs.
    attachments = await db.transaction(async (tx) => {
      const batch = await lockAllocatedBatch(tx, ownerId, uploadBatchId);
      if (batch?.prepared) {
        return batch.prepared.attachments;
      }
      if (batch) {
        await retireAgentUploadBatches(tx, ownerId, [batch]);
      }
      return null;
    });
  }
  if (attachments === null) {
    const queued = await pendingAssetDeletions(db, ownerId, assetIds);
    await cleanUpAssets(
      db,
      ownerId,
      queued.map(({ assetId }) => assetId)
    );
    return null;
  }
  return { uploadBatchId, attachments };
};

export const publishAgentUpload = async <T>(
  { ownerId, connectionId }: UploadOwner,
  id: string,
  publish: (
    tx: DatabaseTransaction,
    attachments: UploadedAttachment[]
  ) => Promise<T>
) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  const outcome = await db.transaction(async (tx) => {
    const [batch] = await tx
      .select()
      .from(agentUploadBatch)
      .where(
        and(
          eq(agentUploadBatch.id, id),
          eq(agentUploadBatch.ownerId, ownerId),
          eq(agentUploadBatch.connectionId, connectionId),
          gt(agentUploadBatch.expiresAt, sql`clock_timestamp()`)
        )
      )
      .for("update");
    if (!batch?.prepared) {
      throw new ORPCError("NOT_FOUND", {
        message:
          "Upload batch is unavailable. Check whether the Item was created before uploading again.",
      });
    }
    try {
      // Roll back all publish writes while retaining the batch lock so a
      // retry cannot claim this batch before a terminal failure retires it.
      const { attachments } = batch.prepared;
      const value = await tx.transaction(
        async (savepoint) => await publish(savepoint, attachments)
      );
      await tx.delete(agentUploadBatch).where(eq(agentUploadBatch.id, id));
      return { published: true as const, value };
    } catch (error) {
      if (
        !(error instanceof ORPCError) ||
        (error.code !== "BAD_REQUEST" && error.code !== "NOT_FOUND")
      ) {
        throw error;
      }
      await retireAgentUploadBatches(tx, ownerId, [batch]);
      return { published: false as const, error, assetIds: batch.assetIds };
    }
  });
  if (!outcome.published) {
    await cleanUpAssets(db, ownerId, outcome.assetIds);
    throw outcome.error;
  }
  return outcome.value;
};
