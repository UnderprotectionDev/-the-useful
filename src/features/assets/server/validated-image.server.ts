import { and, isNotNull, like } from "drizzle-orm";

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
