import { getOwner } from "@/server/access/owner.server";
import { logger } from "@/server/logger.server";

import { libraryMarkdown } from "./export-markdown.server";
import { readExportSnapshot } from "./export-snapshot.server";
import { exportHeaders as headers, zipResponse } from "./export-zip.server";

const unavailableMessage = "Unable to download the Library export. Try again.";

const libraryManifest = (
  records: Awaited<ReturnType<typeof readExportSnapshot>>["records"]
) => {
  const collectionIds = new Set(records.collections.map(({ id }) => id));
  if (
    records.collections.some(
      ({ parentId }) => parentId !== null && !collectionIds.has(parentId)
    )
  ) {
    throw new Error("A Collection parent is unavailable.");
  }
  const { collections, items, ...rest } = records;
  return {
    format: "the-useful-parts-library",
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: collections.map((entry) => ({
      ...entry,
      markdownPath: `collections/${entry.id}.md`,
    })),
    items: items.map((entry) => ({
      ...entry,
      markdownPath: `items/${entry.id}.md`,
    })),
    ...rest,
  };
};

export const downloadLibraryExport = async (request: Request) => {
  try {
    const owner = await getOwner(request.headers);
    if (!owner) {
      return new Response("Unauthorized", { status: 401, headers });
    }
    const { records, assets } = await readExportSnapshot(owner.id);
    const manifest = libraryManifest(records);
    return zipResponse(
      {
        operation: "download_library_export",
        failure: unavailableMessage,
        texts: (function* texts() {
          yield {
            path: "manifest.json",
            text: `${JSON.stringify(manifest, null, 2)}\n`,
          };
          yield* libraryMarkdown(manifest);
        })(),
        assets,
      },
      "library-export.zip",
      request.signal
    );
  } catch {
    logger.warn({
      operation: "download_library_export",
      code: "EXPORT_SNAPSHOT_FAILED",
    });
    return new Response(unavailableMessage, { headers, status: 503 });
  }
};
