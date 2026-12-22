import { ORPCError } from "@orpc/server";
import { and, eq, inArray } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { asset, pendingAssetDeletion } from "@/db/schema/assets";
import type { PreparedAsset } from "@/features/assets/schemas";
import { logger } from "@/server/logger.server";
import {
  isStorageConfigured,
  storeOriginalFile,
} from "@/server/storage/storage.server";

import { inspectOriginalFile } from "./asset-metadata.server";
import { cleanUpAssets } from "./delete-asset.server";

export const stageOriginalAsset = async (
  assetId: string,
  file: File,
  filename = file.name
): Promise<PreparedAsset> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const metadata = await inspectOriginalFile(bytes);
  await storeOriginalFile(assetId, bytes);
  return { assetId, filename, size: file.size, ...metadata };
};

export const persistCaptureAssets = async (
  tx: DatabaseTransaction,
  ownerId: string,
  prepared: PreparedAsset[]
) => {
  if (prepared.length > 0) {
    await tx.insert(asset).values(
      prepared.map(
        ({
          assetId,
          filename,
          sha256,
          mediaType,
          encoding,
          width,
          height,
        }) => ({
          id: assetId,
          ownerId,
          filename,
          sha256,
          mediaType,
          encoding,
          width,
          height,
        })
      )
    );
  }
};

export const withCaptureAssets = async <T>(
  ownerId: string,
  files: File[],
  publish: (
    tx: DatabaseTransaction,
    prepared: PreparedAsset[],
    persist: () => Promise<void>
  ) => Promise<T>
) => {
  const db = getDatabase();
  if (!db || (files.length > 0 && !isStorageConfigured())) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  if (files.length === 0) {
    return await db.transaction(
      async (tx) =>
        await publish(tx, [], async () => {
          await persistCaptureAssets(tx, ownerId, []);
        })
    );
  }

  const allocated = files.map((file) => ({
    file,
    assetId: crypto.randomUUID(),
  }));
  const ids = allocated.map(({ assetId }) => assetId);
  const pending = and(
    eq(pendingAssetDeletion.ownerId, ownerId),
    inArray(pendingAssetDeletion.assetId, ids)
  );
  // Committed before any upload, so an interrupted save leaves no unknown file.
  const reserve = async () => {
    await db
      .insert(pendingAssetDeletion)
      .values(ids.map((assetId) => ({ assetId, ownerId })))
      .onConflictDoNothing();
  };

  const lockPending = async (tx: DatabaseTransaction) =>
    await tx
      .select({ id: pendingAssetDeletion.assetId })
      .from(pendingAssetDeletion)
      .where(pending)
      .orderBy(pendingAssetDeletion.assetId)
      .for("update");

  let published: { value: T } | undefined;
  const attempt = async () => {
    await reserve();
    return await db.transaction(async (tx) => {
      const locked = await lockPending(tx);
      if (locked.length !== ids.length) {
        return null;
      }
      // Let every upload settle before the locks are released, so cleanup never
      // races an upload that is still running.
      const staged = await Promise.allSettled(
        allocated.map(
          async ({ assetId, file }) => await stageOriginalAsset(assetId, file)
        )
      );
      const prepared = staged.map((result) => {
        if (result.status === "rejected") {
          throw new ORPCError("INTERNAL_SERVER_ERROR");
        }
        return result.value;
      });
      let persisted = false;
      const value = await publish(tx, prepared, async () => {
        await persistCaptureAssets(tx, ownerId, prepared);
        const deleted = await tx
          .delete(pendingAssetDeletion)
          .where(pending)
          .returning({ id: pendingAssetDeletion.assetId });
        if (deleted.length !== ids.length) {
          throw new ORPCError("INTERNAL_SERVER_ERROR");
        }
        persisted = true;
      });
      if (persisted) {
        published = { value };
      }
      return { value, persisted };
    });
  };
  try {
    // "Retry file cleanup" can remove the records between the two steps. Nothing
    // is uploaded yet then, so the save starts over.
    const outcome = (await attempt()) ?? (await attempt());
    if (!outcome) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    if (!outcome.persisted) {
      await cleanUpAssets(db, ownerId, ids);
    }
    return outcome.value;
  } catch (error) {
    try {
      if (published) {
        // The connection can fail after COMMIT. Wait for the original
        // transaction's locks before reading the durable asset metadata.
        const committed = await db.transaction(async (tx) => {
          await lockPending(tx);
          const rows = await tx
            .select({ id: asset.id })
            .from(asset)
            .where(and(eq(asset.ownerId, ownerId), inArray(asset.id, ids)));
          return rows.length === ids.length;
        });
        if (committed) {
          return published.value;
        }
      }
      await cleanUpAssets(db, ownerId, ids);
    } catch {
      logger.warn(
        { operation: "capture_assets" },
        "Asset publication outcome unavailable"
      );
    }
    throw error;
  }
};
