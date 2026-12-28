import { folderNames, packageEntryName } from "@/features/export/package-names";
import { getOwner } from "@/server/access/owner.server";
import { logger } from "@/server/logger.server";

import { groupBy, libraryMarkdown } from "./export-markdown.server";
import { readExportSnapshot } from "./export-snapshot.server";
import type { ExportRecords } from "./export-snapshot.server";
import {
  exportHeaders,
  withRecordPaths,
  zipResponse,
} from "./export-zip.server";

const unavailableMessage = "Unable to download the Library export. Try again.";

// Files are named after their Collection or Item, and a Collection's file sits
// in the folder of its parent. The older of two equal names stays plain.
const markdownPaths = ({ collections, items }: ExportRecords) => {
  const paths = new Map<string, string>();
  const children = groupBy(collections, ({ parentId }) => parentId);
  const place = (parentId: string | null, folder: string) => {
    const names = folderNames();
    for (const { id, name } of children.get(parentId) ?? []) {
      const file = names(packageEntryName(name), ".md");
      paths.set(id, `${folder}${file}`);
      place(id, `${folder}${file.slice(0, -".md".length)}/`);
    }
  };
  place(null, "collections/");
  const names = folderNames();
  // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
  const oldestFirst = [...items].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
  );
  for (const { id, title } of oldestFirst) {
    paths.set(id, `items/${names(packageEntryName(title), ".md")}`);
  }
  return paths;
};

const libraryManifest = (records: ExportRecords) => {
  const collectionIds = new Set(records.collections.map(({ id }) => id));
  if (
    records.collections.some(
      ({ parentId }) => parentId !== null && !collectionIds.has(parentId)
    )
  ) {
    throw new Error("A Collection parent is unavailable.");
  }
  const paths = markdownPaths(records);
  return withRecordPaths(records, {
    collection: ({ id }) => ({ markdownPath: paths.get(id) ?? "" }),
    item: ({ id }) => ({ markdownPath: paths.get(id) ?? "" }),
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
