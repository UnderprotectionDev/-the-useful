import { ORPCError } from "@orpc/server";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { serverEnv } from "@/env.server";
import { logger } from "@/server/logger.server";
import {
  removeStoredFile,
  storeOriginalFile,
} from "@/server/storage/local-storage.server";

import { inspectOriginalFile } from "./asset-metadata.server";

interface PreparedAsset {
  assetId: string;
  filename: string;
  size: number;
  mediaType: string;
  kind: "image" | "file";
  sha256: string;
  encoding: string | null;
  width: number | null;
  height: number | null;
}

export const withCaptureAssets = async <T>(
  ownerId: string,
  files: File[],
  publish: (
    prepared: PreparedAsset[],
    persist: (tx: DatabaseTransaction) => Promise<void>
  ) => Promise<T>
) => {
  const directory = serverEnv.PRIVATE_STORAGE_DIR;
  if (files.length > 0 && directory === undefined) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  const stagedIds = files.map(() => crypto.randomUUID());
  try {
    const staged = await Promise.allSettled(
      files.map(async (file, index): Promise<PreparedAsset> => {
        const assetId = stagedIds[index];
        if (assetId === undefined || directory === undefined) {
          throw new ORPCError("INTERNAL_SERVER_ERROR");
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const metadata = await inspectOriginalFile(bytes);
        await storeOriginalFile(directory, assetId, bytes);
        return {
          assetId,
          filename: file.name,
          size: file.size,
          ...metadata,
        };
      })
    );
    const prepared = staged.map((result) => {
      if (result.status === "rejected") {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      return result.value;
    });
    return await publish(prepared, async (tx) => {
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
    });
  } catch (error) {
    if (directory !== undefined) {
      await Promise.all(
        stagedIds.map(async (assetId) => {
          try {
            await removeStoredFile(directory, assetId);
          } catch {
            logger.error({ assetId }, "Unable to clean up staged asset");
          }
        })
      );
    }
    throw error;
  }
};
