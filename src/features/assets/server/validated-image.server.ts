import { and, eq, isNotNull, like, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows } from "@/db/json-rows.server";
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

const imageSizeFields = {
  id: asset.id,
  width: asset.width,
  height: asset.height,
};

export const imageSizeSnapshot = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  assetIds: SQL
) =>
  jsonRows(
    db
      .select(imageSizeFields)
      .from(asset)
      .where(
        and(
          eq(asset.ownerId, ownerId),
          sql`${asset.id} = ANY(${assetIds})`,
          validatedImageAssetFilter
        )
      ),
    imageSizeFields
  );

export const asImageSizes = (
  images: Pick<typeof asset.$inferSelect, keyof typeof imageSizeFields>[]
) =>
  Object.fromEntries(
    images.flatMap(({ id, width, height }) =>
      width === null || height === null ? [] : [[id, { width, height }]]
    )
  );
