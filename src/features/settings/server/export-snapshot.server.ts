import { getDatabase } from "@/db/client.server";
import { readExportAssets } from "@/features/assets/public.server";
import {
  readExportCollections,
  readExportMemberships,
} from "@/features/collections/public.server";
import {
  mapContentAssets,
  readExportItems,
} from "@/features/items/public.server";

const fileExtension = /\.[a-z\d]{1,16}$/iu;

export const readExportSnapshot = async (ownerId: string) => {
  const db = getDatabase();
  if (!db) {
    throw new Error("Library database is unavailable.");
  }
  const snapshot = await db.transaction(
    async (tx) => ({
      collections: await readExportCollections(tx, ownerId),
      memberships: await readExportMemberships(tx, ownerId),
      ...(await readExportItems(tx, ownerId)),
      assets: await readExportAssets(tx, ownerId),
    }),
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );

  const assets = new Map(
    snapshot.assets.map(({ storageId, ...metadata }) => {
      // The storage key is private. One archive ID is shared by every reference
      // to the same object, including references on different Items.
      const id = crypto.randomUUID();
      const extension = fileExtension.exec(metadata.filename)?.[0] ?? "";
      return [
        storageId,
        { ...metadata, id, path: `assets/${id}/original${extension}` },
      ] as const;
    })
  );
  const archiveId = (storageId: string) => {
    const entry = assets.get(storageId);
    if (!entry) {
      throw new Error("An Item references an unavailable Library asset.");
    }
    return entry.id;
  };

  const collections = snapshot.collections.map((entry) => ({
    ...entry,
    markdownPath: `collections/${entry.id}.md`,
  }));
  const collectionIds = new Set(collections.map(({ id }) => id));
  if (
    collections.some(
      ({ parentId }) => parentId !== null && !collectionIds.has(parentId)
    )
  ) {
    throw new Error("A Collection parent is unavailable.");
  }

  const items = snapshot.items.map(
    ({ content, skill, staticPreviewAssetIds, ...entry }) => ({
      ...entry,
      markdownPath: `items/${entry.id}.md`,
      staticPreviewAssetIds: staticPreviewAssetIds.map(archiveId),
      skill: skill && { ...skill, entryAssetId: archiveId(skill.entryAssetId) },
      content: {
        ...content,
        doc: {
          ...content.doc,
          content: content.doc.content.map((node) =>
            mapContentAssets(node, (reference) => ({
              ...reference,
              attrs: {
                ...reference.attrs,
                assetId: archiveId(reference.attrs.assetId),
              },
            }))
          ),
        },
      },
    })
  );

  const { memberships, relationships, sources, verifications } = snapshot;
  return {
    manifest: {
      format: "the-useful-parts-library",
      version: 1,
      exportedAt: new Date().toISOString(),
      collections,
      items,
      memberships,
      relationships,
      sources,
      verifications,
      regionComments: snapshot.regionComments.map(
        ({ assetId, ...comment }) => ({
          ...comment,
          assetId: archiveId(assetId),
        })
      ),
      assets: [...assets.values()],
    },
    assets,
  };
};

export type ExportManifest = Awaited<
  ReturnType<typeof readExportSnapshot>
>["manifest"];
