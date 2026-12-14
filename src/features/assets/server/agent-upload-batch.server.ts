import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray, lte, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { agentUploadBatch } from "@/db/schema/assets";
import type { UploadedAttachment } from "@/features/assets/schemas";
import { logger } from "@/server/logger.server";
import { isStorageConfigured } from "@/server/storage/storage.server";

import { stageOriginalAsset } from "./capture-asset.server";
import { cleanUpAssets, queueAssetDeletions } from "./delete-asset.server";

type UploadOwner = Pick<
  typeof agentUploadBatch.$inferSelect,
  "ownerId" | "connectionId"
>;

const batchExpiry = sql`clock_timestamp() + interval '30 minutes'`;

const retireBatches = async (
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

const reapExpiredBatches = async (
  db: NonNullable<ReturnType<typeof getDatabase>>,
  ownerId: string
) => {
  const retired = await db.transaction(async (tx) => {
    const expired = await tx
      .select({
        id: agentUploadBatch.id,
        assetIds: agentUploadBatch.assetIds,
      })
      .from(agentUploadBatch)
      .where(
        and(
          eq(agentUploadBatch.ownerId, ownerId),
          lte(agentUploadBatch.expiresAt, sql`clock_timestamp()`)
        )
      )
      .orderBy(agentUploadBatch.expiresAt, agentUploadBatch.id)
      .limit(4)
      .for("update", { skipLocked: true });
    return await retireBatches(tx, ownerId, expired);
  });
  await cleanUpAssets(db, ownerId, retired);
};

export const stageAgentUpload = async (
  { ownerId, connectionId }: UploadOwner,
  entries: { file: File; relativePath: string }[]
) => {
  const db = getDatabase();
  if (!(db && isStorageConfigured())) {
    return null;
  }
  await reapExpiredBatches(db, ownerId);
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
  const attachments = await db.transaction(async (tx) => {
    const [batch] = await tx
      .select({ id: agentUploadBatch.id })
      .from(agentUploadBatch)
      .where(eq(agentUploadBatch.id, uploadBatchId))
      .for("update");
    if (!batch) {
      return null;
    }
    const prepared: UploadedAttachment[] = [];
    try {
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
    } catch {
      logger.warn({
        operation: "agent_upload",
        code: "ASSET_WRITE_FAILED",
        uploadBatchId,
      });
      await retireBatches(tx, ownerId, [{ id: uploadBatchId, assetIds }]);
      return null;
    }
    await tx
      .update(agentUploadBatch)
      .set({ prepared: { attachments: prepared }, expiresAt: batchExpiry })
      .where(eq(agentUploadBatch.id, uploadBatchId));
    return prepared;
  });
  if (attachments === null) {
    await cleanUpAssets(db, ownerId, assetIds);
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
      await retireBatches(tx, ownerId, [batch]);
      return { published: false as const, error, assetIds: batch.assetIds };
    }
  });
  if (!outcome.published) {
    await cleanUpAssets(db, ownerId, outcome.assetIds);
    throw outcome.error;
  }
  return outcome.value;
};
