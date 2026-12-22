import { getOwner } from "@/server/access/owner.server";
import { logger } from "@/server/logger.server";

import { libraryMarkdown } from "./export-markdown.server";
import { readExportSnapshot } from "./export-snapshot.server";
import type { ExportRecords } from "./export-snapshot.server";
import {
  exportHeaders,
  withRecordPaths,
  zipResponse,
} from "./export-zip.server";

const unavailableMessage = "Unable to download the Library export. Try again.";

const libraryManifest = (records: ExportRecords) => {
  const collectionIds = new Set(records.collections.map(({ id }) => id));
  if (
    records.collections.some(
      ({ parentId }) => parentId !== null && !collectionIds.has(parentId)
    )
  ) {
    throw new Error("A Collection parent is unavailable.");
  }
  return withRecordPaths(records, {
    collection: ({ id }) => ({ markdownPath: `collections/${id}.md` }),
    item: ({ id }) => ({ markdownPath: `items/${id}.md` }),
  });
};

export const downloadLibraryExport = async (request: Request) => {
  try {
    const owner = await getOwner(request.headers);
    if (!owner) {
      return new Response("Unauthorized", {
        status: 401,
        headers: exportHeaders,
      });
    }
    const { records, assets } = await readExportSnapshot(owner.id);
    const manifest = libraryManifest(records);
    return zipResponse(
      {
        operation: "download_library_export",
        failure: unavailableMessage,
        format: "the-useful-parts-library",
        manifest,
        markdown: (missing) => libraryMarkdown(manifest, missing),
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
    return new Response(unavailableMessage, {
      headers: exportHeaders,
      status: 503,
    });
  }
};
