import { ORPCError } from "@orpc/server";
import { fileTypeFromBuffer } from "file-type";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { serverEnv } from "@/env.server";
import { logger } from "@/server/logger.server";
import {
  removeStoredFile,
  storeOriginalFile,
} from "@/server/storage/local-storage.server";

export const withCaptureAsset = async <T>(
  ownerId: string,
  file: File,
  publish: (prepared: {
    assetId: string;
    filename: string;
    size: number;
    mediaType: string;
    kind: "image" | "file";
    persist: (tx: DatabaseTransaction) => Promise<void>;
  }) => Promise<T>
) => {
  const directory = serverEnv.PRIVATE_STORAGE_DIR;
  if (directory === undefined) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  const assetId = crypto.randomUUID();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = await fileTypeFromBuffer(bytes).catch(() => null);
  const mediaType = signature?.mime ?? "application/octet-stream";
  const kind = mediaType.startsWith("image/") ? "image" : "file";
  try {
    await storeOriginalFile(directory, assetId, bytes);
    return await publish({
      assetId,
      filename: file.name,
      size: file.size,
      mediaType,
      kind,
      persist: async (tx) => {
        await tx
          .insert(asset)
          .values({ id: assetId, ownerId, filename: file.name });
      },
    });
  } catch (error) {
    try {
      await removeStoredFile(directory, assetId);
    } catch {
      logger.error({ assetId }, "Unable to clean up staged asset");
    }
    throw error;
  }
};
