import { and, eq, inArray, isNotNull, like } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";

const imageMediaTypePrefix = "image/";

// Image dimensions are written only for formats validated by the Assets
// preparation service. Keep the SQL discovery predicate and the delivery
// check together so that both boundaries apply the same metadata policy.
export const validatedImageAssetFilter = and(
  like(asset.mediaType, `${imageMediaTypePrefix}%`),
  isNotNull(asset.width),
  isNotNull(asset.height)
);

export const hasValidatedImageMetadata = ({
  mediaType,
  width,
  height,
}: Pick<typeof asset.$inferSelect, "mediaType" | "width" | "height">) =>
  mediaType !== null &&
  mediaType.startsWith(imageMediaTypePrefix) &&
  width !== null &&
  height !== null;

export const readImageSizes = async (ownerId: string, assetIds: string[]) => {
  const db = getDatabase();
  if (!db || assetIds.length === 0) {
    return {};
  }
  const images = await db
    .select({ id: asset.id, width: asset.width, height: asset.height })
    .from(asset)
    .where(
      and(
        eq(asset.ownerId, ownerId),
        inArray(asset.id, assetIds),
        validatedImageAssetFilter
      )
    );
  return Object.fromEntries(
    images.flatMap(({ id, width, height }) =>
      width === null || height === null ? [] : [[id, { width, height }]]
    )
  );
};
