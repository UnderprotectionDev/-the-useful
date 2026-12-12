import { and, eq } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset } from "@/db/schema/items";

import { visibleIn } from "./item-record.server";

export const agentAssetDownloadPath = (itemId: string, assetId: string) =>
  `/api/agent/items/${encodeURIComponent(itemId)}/assets/${encodeURIComponent(assetId)}`;

export const findCurrentItemAsset = async (
  ownerId: string,
  itemId: string,
  assetId: string
) => {
  const db = getDatabase();
  if (!db) {
    throw new Error("Library database is unavailable.");
  }
  const [entry] = await db
    .select({
      id: asset.id,
      itemId: item.id,
      filename: asset.filename,
      mediaType: asset.mediaType,
      width: asset.width,
      height: asset.height,
    })
    .from(itemAsset)
    .innerJoin(item, eq(item.id, itemAsset.itemId))
    .innerJoin(asset, eq(asset.id, itemAsset.assetId))
    .where(
      and(
        eq(item.id, itemId),
        eq(item.ownerId, ownerId),
        visibleIn("library"),
        eq(asset.id, assetId),
        eq(asset.ownerId, ownerId)
      )
    );
  return entry;
};
