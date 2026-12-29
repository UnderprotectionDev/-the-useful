import { collectionParams } from "@/features/collections/params";
import { subtreeExportScope } from "@/features/collections/public.server";
import { folderNames, packageEntryName } from "@/features/export/package-names";
import { collectionPackageParams } from "@/features/export/params";
import { validityLabels } from "@/features/items/schemas";
import { getOwner } from "@/server/access/owner.server";
import { logger } from "@/server/logger.server";

import {
  assetPaths,
  collectionGuidanceMarkdown,
  groupBy,
  itemMarkdown,
  itemSources,
  link,
  missingAssetsMarkdown,
  singleLine,
} from "./export-markdown.server";
import { readExportSnapshot } from "./export-snapshot.server";
import type {
  ExportCollection,
  ExportItem,
  ExportRecords,
} from "./export-snapshot.server";
import {
  exportHeaders,
  withRecordPaths,
  zipResponse,
} from "./export-zip.server";
import {
  evidenceMarkdown,
  packageRelationships,
  regionCommentsMarkdown,
  relationshipMarkdown,
} from "./package-item-markdown.server";

const unavailableMessage =
  "Unable to download the Collection package. Try again.";
const relationshipScope =
  "Relationships to Items outside this package are not listed.";
const deprecatedSuffix = (validity: ExportItem["validity"]) =>
  validity === "deprecated" ? ` · ${validityLabels.deprecated}` : "";

const operation = "download_collection_package";
const notFound = () =>
  new Response("Collection not found.", {
    status: 404,
    headers: exportHeaders,
  });

const unauthorized = () =>
  new Response("Unauthorized", { status: 401, headers: exportHeaders });

const compare = (a: string, b: string) => a.localeCompare(b);

interface Folder {
  collection: ExportCollection;
  // Relative to the package root, with a trailing slash ("" for the root).
  path: string;
  subfolders: Folder[];
  files: { name: string; entry: ExportItem }[];
}

// Mirrors the subtree as folders. Each folder holds a README.md for its
// Collection, its child Collection folders, then one Markdown file per Item
// filed directly in it. On a name collision the earlier Collection name or
// Item keeps the plain name.
const planFolders = (records: ExportRecords, rootId: string) => {
  const children = groupBy(records.collections, ({ parentId }) => parentId);
  const items = new Map(records.items.map((entry) => [entry.id, entry]));
  const filed = groupBy(
    records.memberships,
    ({ collectionId }) => collectionId
  );
  const itemPaths = new Map<string, string[]>();

  const planFolder = (collection: ExportCollection, path: string): Folder => {
    const names = folderNames(
      path === ""
        ? ["README.md", "INDEX.md", "manifest.json", "assets"]
        : ["README.md"]
    );
    const subfolders = [...(children.get(collection.id) ?? [])]
      // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
      .sort((a, b) => compare(a.name, b.name) || compare(a.id, b.id))
      .map((child) =>
        planFolder(child, `${path}${names(packageEntryName(child.name), "")}/`)
      );
    const files = (filed.get(collection.id) ?? [])
      .flatMap(({ itemId }) => items.get(itemId) ?? [])
      // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
      .sort(
        (a, b) =>
          a.createdAt.getTime() - b.createdAt.getTime() || compare(a.id, b.id)
      )
      .map((entry) => {
        const name = names(packageEntryName(entry.title), ".md");
        const paths = itemPaths.get(entry.id) ?? [];
        paths.push(`${path}${name}`);
        itemPaths.set(entry.id, paths);
        return { name, entry };
      });
    return { collection, path, subfolders, files };
  };
  const root = records.collections.find(({ id }) => id === rootId);
  return root ? { root: planFolder(root, ""), itemPaths } : null;
};

type PackagePlan = NonNullable<ReturnType<typeof planFolders>>;

const flatten = (
  folder: Folder,
  parent?: Folder
): { folder: Folder; parent: Folder | undefined }[] => [
  { folder, parent },
  ...folder.subfolders.flatMap((child) => flatten(child, folder)),
];

const folderMarkdown = (
  { collection, path, subfolders, files }: Folder,
  parent: Folder | undefined,
  missingFiles: string
) =>
  [
    `# ${singleLine(collection.name)}\n`,
    parent
      ? `\nParent Collection: ${link(parent.collection.name, "../README.md")}\n`
      : "",
    parent === undefined ? `\n${relationshipScope}\n` : "",
    missingFiles,
    collectionGuidanceMarkdown(collection),
    subfolders.length > 0
      ? `\n## Collections\n\n${subfolders
          .map(
            (child) =>
              `- ${link(child.collection.name, `${child.path.slice(path.length)}README.md`)}`
          )
          .join("\n")}\n`
      : "",
    files.length > 0
      ? `\n## Items\n\n${files
          .map(
            ({ name, entry }) =>
              `- ${link(entry.title, name)}${deprecatedSuffix(entry.validity)} · Item ID: ${entry.id}`
          )
          .join("\n")}\n`
      : "",
  ].join("");

const packageMarkdown = function* packageMarkdown(
  manifest: ReturnType<typeof packageManifest>,
  root: Folder,
  missingAssets: Parameters<typeof missingAssetsMarkdown>[0]
) {
  // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
  const items = [...manifest.items].sort(
    (a, b) => compare(a.title, b.title) || compare(a.id, b.id)
  );
  const index = [
    `# ${singleLine(root.collection.name)} package index`,
    "Each Item appears in every folder of this package where it is filed. Copies of the same Item share one Item ID, listed here and at the top of each Item file. [manifest.json](manifest.json) holds the same index with full metadata. Original files are under `assets/`.",
    manifest.includeArchived
      ? "Archived Items are included. Items in Trash are not."
      : "Archived Items and Items in Trash are not included.",
    relationshipScope,
    "## Items",
    ...items.map(({ title, id, lifecycle, validity, packagePaths }) =>
      [
        `- ${singleLine(title)} (${lifecycle})${deprecatedSuffix(validity)} · Item ID: ${id}`,
        ...packagePaths.map((path) => `  - ${link(path, path)}`),
      ].join("\n")
    ),
  ];
  yield { path: "INDEX.md", text: `${index.join("\n\n")}\n` };

  const assets = assetPaths(manifest);
  const sources = itemSources(manifest);
  const relationships = packageRelationships(manifest);
  const verifications = groupBy(manifest.verifications, ({ itemId }) => itemId);
  const comments = groupBy(manifest.regionComments, ({ itemId }) => itemId);
  for (const { folder, parent } of flatten(root)) {
    yield {
      path: `${folder.path}README.md`,
      text: folderMarkdown(
        folder,
        parent,
        parent === undefined ? missingAssetsMarkdown(missingAssets) : ""
      ),
    };
    const assetPrefix = "../".repeat(folder.path.split("/").length - 1);
    for (const { name, entry } of folder.files) {
      const { notices, sections } = relationshipMarkdown(
        entry,
        folder.path,
        relationships.get(entry.id) ?? []
      );
      yield {
        path: `${folder.path}${name}`,
        text: itemMarkdown(entry, assets, sources, {
          assetPrefix,
          showId: true,
          packageDetails: {
            notices,
            sections: [
              ...sections,
              ...evidenceMarkdown(
                sources.get(entry.id) ?? [],
                verifications.get(entry.id) ?? []
              ),
              regionCommentsMarkdown(
                entry,
                assets,
                assetPrefix,
                comments.get(entry.id) ?? []
              ),
            ],
          },
        }),
      };
    }
  }
};

// A subset of the Library export manifest. Collection and Item records keep
// their Library export fields; the package adds its root, its archive option,
// each Collection folder's README and every copy of an Item.
const packageManifest = (
  records: ExportRecords,
  plan: PackagePlan,
  includeArchived: boolean
) => {
  const readmePaths = new Map(
    flatten(plan.root).map(({ folder: { collection, path } }) => [
      collection.id,
      `${path}README.md`,
    ])
  );
  return {
    rootCollectionId: plan.root.collection.id,
    includeArchived,
    ...withRecordPaths(records, {
      collection: ({ id }) => ({ readmePath: readmePaths.get(id) ?? "" }),
      item: ({ id }) => {
        // Copies are in folder order, so the first is the canonical copy.
        const packagePaths = plan.itemPaths.get(id) ?? [];
        return { markdownPath: packagePaths[0] ?? "", packagePaths };
      },
    }),
  };
};

export const downloadCollectionPackage = async (
  request: Request,
  collectionId: string
) => {
  try {
    const owner = await getOwner(request.headers);
    if (!owner) {
      return unauthorized();
    }
    const params = collectionParams.safeParse({ collectionId });
    if (!params.success) {
      return notFound();
    }
    const id = params.data.collectionId;
    const search = collectionPackageParams.safeParse(
      Object.fromEntries(new URL(request.url).searchParams)
    );
    // Any other value keeps the default package without Archived Items.
    const includeArchived = search.success && search.data.archived === "true";
    const { records, assets } = await readExportSnapshot(
      owner.id,
      subtreeExportScope(owner.id, id, includeArchived)
    );
    const plan = planFolders(records, id);
    if (!plan) {
      return notFound();
    }
    const manifest = packageManifest(records, plan, includeArchived);
    return zipResponse(
      {
        operation,
        failure: unavailableMessage,
        root: `${packageEntryName(plan.root.collection.name)}/`,
        format: "the-useful-parts-collection-package",
        manifest,
        markdown: (missing) => packageMarkdown(manifest, plan.root, missing),
        assets,
      },
      "collection-package.zip",
      request.signal
    );
  } catch {
    logger.warn({ operation, code: "EXPORT_SNAPSHOT_FAILED" });
    return new Response(unavailableMessage, {
      headers: exportHeaders,
      status: 503,
    });
  }
};
