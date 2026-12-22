import { getDatabase } from "@/db/client.server";
import { readExportAssets } from "@/features/assets/public.server";
import {
  readExportCollections,
  readExportMemberships,
} from "@/features/collections/public.server";
import type { ExportScope } from "@/features/collections/public.server";
import {
  mapContentAssets,
  readExportItems,
} from "@/features/items/public.server";

const fileExtension = /\.[a-z\d]{1,16}$/iu;

// Reads the owner's Library, or only the records inside `scope`, from one
// consistent PostgreSQL snapshot.
export const readExportSnapshot = async (
  ownerId: string,
  scope?: ExportScope
) => {
  const db = getDatabase();
  if (!db) {
    throw new Error("Library database is unavailable.");
  }
  const snapshot = await db.transaction(
    async (tx) => ({
      collections: await readExportCollections(tx, ownerId, scope),
      memberships: await readExportMemberships(tx, ownerId, scope),
      ...(await readExportItems(tx, ownerId, scope?.items)),
      assets: await readExportAssets(tx, ownerId, scope?.items),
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

  const items = snapshot.items.map(
    ({ content, skill, agentAssetIds, staticPreviewAssetIds, ...entry }) => ({
      ...entry,
      agentAssetIds: agentAssetIds.map(archiveId),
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

  const { collections, memberships, relationships, sources, verifications } =
    snapshot;
  return {
    records: {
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

export type ExportSnapshot = Awaited<ReturnType<typeof readExportSnapshot>>;
export type ExportRecords = ExportSnapshot["records"];
export type ExportItem = ExportRecords["items"][number];
export type ExportCollection = ExportRecords["collections"][number];
