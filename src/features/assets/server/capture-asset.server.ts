import { ORPCError } from "@orpc/server";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import type { PreparedAsset } from "@/features/assets/schemas";
import { logger } from "@/server/logger.server";
import {
  isStorageConfigured,
  removeStoredFile,
  storeOriginalFile,
} from "@/server/storage/storage.server";

import { inspectOriginalFile } from "./asset-metadata.server";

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
    prepared: PreparedAsset[],
    persist: (tx: DatabaseTransaction) => Promise<void>
  ) => Promise<T>
) => {
  if (files.length > 0 && !isStorageConfigured()) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  const stagedIds = files.map(() => crypto.randomUUID());
  try {
    const staged = await Promise.allSettled(
      files.map(async (file, index): Promise<PreparedAsset> => {
        const assetId = stagedIds[index];
        if (assetId === undefined) {
          throw new ORPCError("INTERNAL_SERVER_ERROR");
        }
        return await stageOriginalAsset(assetId, file);
      })
    );
    const prepared = staged.map((result) => {
      if (result.status === "rejected") {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      return result.value;
    });
    return await publish(prepared, async (tx) => {
      await persistCaptureAssets(tx, ownerId, prepared);
    });
  } catch (error) {
    if (files.length > 0) {
      await Promise.all(
        stagedIds.map(async (assetId) => {
          try {
            await removeStoredFile(assetId);
          } catch {
            logger.error({ assetId }, "Unable to clean up staged asset");
          }
        })
      );
    }
    throw error;
  }
};
