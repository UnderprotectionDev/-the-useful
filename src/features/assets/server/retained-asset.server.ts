import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { storedFileSize } from "@/server/storage/storage.server";

// Retained references no longer have a node in the canonical document. Recover
// their immutable metadata from the asset record and original object size.
export const retainedAssetMetadata = async (
  tx: DatabaseTransaction,
  ownerId: string,
  assetId: string
) => {
  const [stored] = await tx
    .select()
    .from(asset)
    .where(and(eq(asset.id, assetId), eq(asset.ownerId, ownerId)));
  if (!stored) {
    throw new ORPCError("BAD_REQUEST", {
      message: "An attachment is no longer available.",
    });
  }
  return {
    assetId,
    filename: stored.filename,
    mediaType: stored.mediaType ?? "application/octet-stream",
    size: await storedFileSize(assetId),
    kind:
      stored.mediaType !== null &&
      stored.mediaType.startsWith("image/") &&
      stored.width !== null &&
      stored.height !== null
        ? ("image" as const)
        : ("file" as const),
  };
};
