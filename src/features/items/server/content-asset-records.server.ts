import { ORPCError } from "@orpc/server";
import { and, eq, inArray, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset, itemRetainedAsset } from "@/db/schema/items";
import { retainedAssetMetadata } from "@/features/assets/public.server";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  assetNodes,
  assetReferences,
  mapContentAssets,
} from "@/features/items/content/serialization";
import type { AssetNode } from "@/features/items/content/serialization";
import { contentDocument } from "@/features/items/content/validation";

import { visibleIn } from "./item-record.server";

const currentAssetScope = (ownerId: string, itemId: string) =>
  and(eq(itemAsset.itemId, itemId), eq(asset.ownerId, ownerId));

export const currentOwnedAssetIds = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  itemId: string
) =>
  sql<string[]>`ARRAY(${db
    .select({ id: asset.id })
    .from(itemAsset)
    .innerJoin(asset, eq(asset.id, itemAsset.assetId))
    .where(currentAssetScope(ownerId, itemId))})`;

export const findCurrentItemAsset = async (
  ownerId: string,
  itemId: string,
  assetId: string,
  tx?: DatabaseTransaction
) => {
  const db = tx ?? getDatabase();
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
        currentAssetScope(ownerId, itemId),
        eq(item.ownerId, ownerId),
        visibleIn("library"),
        eq(asset.id, assetId)
      )
    );
  return entry;
};

export const currentItemAssets = async (
  tx: DatabaseTransaction,
  id: string
) => {
  const current = await tx
    .select({ assetId: itemAsset.assetId })
    .from(itemAsset)
    .where(eq(itemAsset.itemId, id));
  return current.map(({ assetId }) => assetId);
};

type StoredAsset = Pick<
  AssetNode["attrs"],
  "assetId" | "filename" | "mediaType" | "size"
> & { kind: AssetNode["type"] };

const unavailableAttachment = () =>
  new ORPCError("BAD_REQUEST", {
    message: "An attachment is no longer available.",
  });

// Metadata of files the Item already holds, in its current Content or retained
// after an edit. Any other file is rejected. The caller locks the Item.
const heldAssetMetadata = async (
  tx: DatabaseTransaction,
  ownerId: string,
  holder: { id: string; content: ContentDocument },
  assetIds: string[]
): Promise<Map<string, StoredAsset>> => {
  if (assetIds.length === 0) {
    return new Map();
  }
  const held = await tx
    .select({ id: asset.id })
    .from(asset)
    .where(
      and(
        eq(asset.ownerId, ownerId),
        inArray(asset.id, assetIds),
        or(
          inArray(
            asset.id,
            tx
              .select({ id: itemAsset.assetId })
              .from(itemAsset)
              .where(eq(itemAsset.itemId, holder.id))
          ),
          inArray(
            asset.id,
            tx
              .select({ id: itemRetainedAsset.assetId })
              .from(itemRetainedAsset)
              .where(eq(itemRetainedAsset.itemId, holder.id))
          )
        )
      )
    );
  if (held.length !== assetIds.length) {
    throw unavailableAttachment();
  }
  // The existing canonical Content also covers legacy assets whose
  // metadata predates the current storage inspector.
  const currentNodes = new Map(
    assetNodes(holder.content).map(({ type, attrs }) => [
      attrs.assetId,
      { ...attrs, kind: type },
    ])
  );
  return new Map(
    await Promise.all(
      assetIds.map(
        async (assetId) =>
          [
            assetId,
            currentNodes.get(assetId) ??
              (await retainedAssetMetadata(tx, ownerId, assetId)),
          ] as const
      )
    )
  );
};

// Resolve every attachment in a draft to stored metadata: a file uploaded with
// the draft, or one that the holder Item already has.
export const resolveContentAssets = async (
  tx: DatabaseTransaction,
  ownerId: string,
  draft: ContentDocument,
  uploaded: ReadonlyMap<string, StoredAsset | undefined>,
  holder: { id: string; content: ContentDocument } | null
) => {
  const existingIds = [
    ...new Set(assetReferences(draft).map(({ assetId }) => assetId)),
  ].filter((assetId) => !uploaded.has(assetId));
  const held = holder
    ? await heldAssetMetadata(tx, ownerId, holder, existingIds)
    : new Map<string, StoredAsset>();
  return contentDocument.parse({
    ...draft,
    doc: {
      ...draft.doc,
      content: draft.doc.content.map((node) =>
        mapContentAssets(node, ({ attrs }) => {
          const stored = uploaded.get(attrs.assetId) ?? held.get(attrs.assetId);
          if (!stored) {
            throw unavailableAttachment();
          }
          return {
            type: stored.kind,
            attrs: {
              ...attrs,
              assetId: stored.assetId,
              filename: stored.filename,
              mediaType: stored.mediaType,
              size: stored.size,
            },
          };
        })
      ),
    },
  });
};

export const replaceItemAssets = async (
  tx: DatabaseTransaction,
  itemId: string,
  current: string[],
  next: string[]
) => {
  await tx.delete(itemAsset).where(eq(itemAsset.itemId, itemId));
  const removed = current.filter((assetId) => !next.includes(assetId));
  if (removed.length > 0) {
    await tx
      .insert(itemRetainedAsset)
      .values(removed.map((assetId) => ({ itemId, assetId })))
      .onConflictDoNothing();
  }
  if (next.length > 0) {
    await tx
      .delete(itemRetainedAsset)
      .where(
        and(
          eq(itemRetainedAsset.itemId, itemId),
          inArray(itemRetainedAsset.assetId, next)
        )
      );
    await tx
      .insert(itemAsset)
      .values(next.map((assetId) => ({ itemId, assetId })));
  }
};
