import { and, eq, exists, inArray, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import {
  item,
  itemAsset,
  itemRegionComment,
  itemRetainedAsset,
} from "@/db/schema/items";

// Selects the original files an export stores: every asset that an exported
// Item's Content, Agent revision or region comments reference.
const exportedAssets = (
  tx: DatabaseTransaction,
  ownerId: string,
  itemIds?: SQL
) => {
  const referencingItem = and(
    eq(item.ownerId, ownerId),
    itemIds && inArray(item.id, itemIds)
  );
  return and(
    eq(asset.ownerId, ownerId),
    or(
      exists(
        tx
          .select({ referenced: sql`1` })
          .from(itemAsset)
          .innerJoin(item, eq(item.id, itemAsset.itemId))
          .where(and(eq(itemAsset.assetId, asset.id), referencingItem))
      ),
      exists(
        tx
          .select({ referenced: sql`1` })
          .from(itemRetainedAsset)
          .innerJoin(item, eq(item.id, itemRetainedAsset.itemId))
          .where(
            and(
              eq(itemRetainedAsset.assetId, asset.id),
              referencingItem,
              sql`${asset.id} = any(${item.agentAssetIds})`
            )
          )
      ),
      exists(
        tx
          .select({ referenced: sql`1` })
          .from(itemRegionComment)
          .innerJoin(item, eq(item.id, itemRegionComment.itemId))
          .where(and(eq(itemRegionComment.assetId, asset.id), referencingItem))
      )
    )
  );
};

export const countExportAssets = async (
  tx: DatabaseTransaction,
  ownerId: string
) => await tx.$count(asset, exportedAssets(tx, ownerId));

export const readExportAssets = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemIds?: SQL
) =>
  await tx
    .select({
      storageId: asset.id,
      filename: asset.filename,
      mediaType: asset.mediaType,
      encoding: asset.encoding,
      sha256: asset.sha256,
      width: asset.width,
      height: asset.height,
    })
    .from(asset)
    .where(exportedAssets(tx, ownerId, itemIds))
    .orderBy(asset.id);
