import { toMarkdown } from "@/features/items/public.server";
import { stanceLabels, validityLabels } from "@/features/items/schemas";

import type {
  ExportCollection,
  ExportItem,
  ExportRecords,
} from "./export-snapshot.server";

export const groupBy = <T, K>(entries: T[], key: (entry: T) => K) => {
  const groups = new Map<K, T[]>();
  for (const entry of entries) {
    const group = groups.get(key(entry));
    if (group) {
      group.push(entry);
    } else {
      groups.set(key(entry), [entry]);
    }
  }
  return groups;
};

const escapeText = (value: string) =>
  value.replaceAll(/[\\`*_{}[\]<>#|~&!+=-]/gu, "\\$&");

export const singleLine = (value: string) =>
  escapeText(value.replaceAll(/\s*\n\s*/gu, " "));

// Paths may contain spaces and parentheses, which end a link destination.
const destination = (path: string) =>
  path
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replaceAll(
        /[()]/gu,
        (character) => `%${character.codePointAt(0)?.toString(16)}`
      )
    )
    .join("/");

export const link = (label: string, path: string) =>
  `[${singleLine(label)}](${destination(path)})`;

export const section = (label: string, text: string | null) =>
  text !== null && text !== "" ? `\n## ${label}\n\n${text}\n` : "";

const textSection = (label: string, text: string | null) =>
  section(label, text === null ? null : escapeText(text));

export const collectionGuidanceMarkdown = ({
  purpose,
  description,
  notes,
  notesDocument,
}: ExportCollection) =>
  [
    textSection("Purpose", purpose),
    textSection("Description", description),
    notesDocument === null
      ? textSection("Notes", notes)
      : section("Notes", toMarkdown(notesDocument)),
  ].join("");

// What the Item page says about the Item, readable without the manifest.
const itemFacts = (entry: ExportItem, sources: ExportRecords["sources"]) =>
  [
    entry.itemType === null ? "" : `Type: ${entry.itemType}`,
    entry.tags.length === 0 ? "" : `Tags: ${singleLine(entry.tags.join(", "))}`,
    entry.stance === "unspecified"
      ? ""
      : `Stance: ${stanceLabels[entry.stance]}`,
    entry.validity === "unspecified"
      ? ""
      : `Validity: ${validityLabels[entry.validity]}`,
    `Lifecycle: ${entry.lifecycle}`,
    `Saved: ${entry.createdAt.toISOString().slice(0, 10)}`,
    ...sources.flatMap(({ url }) => (url === null ? [] : [`Source: <${url}>`])),
  ]
    .filter(Boolean)
    .map((fact) => `- ${fact}\n`)
    .join("");

// `assetPrefix` leads from the Markdown file to the archive root. Collection
// packages repeat an Item in several folders, so their copies show its ID.
export const itemMarkdown = (
  entry: ExportItem,
  assets: Map<string, string>,
  sources: Map<string, ExportRecords["sources"]>,
  {
    assetPrefix,
    showId,
    collections,
    packageDetails,
  }: {
    assetPrefix: string;
    showId: boolean;
    collections?: string[];
    packageDetails?: { notices: string[]; sections: string[] };
  }
) => {
  const content = toMarkdown(entry.content, (id) => {
    const path = assets.get(id);
    if (path === undefined) {
      throw new Error("An archived asset path is missing.");
    }
    return `${assetPrefix}${path}`;
  });
  return [
    `# ${singleLine(entry.title)}\n`,
    ...(packageDetails?.notices.map((notice) => `\n${notice}\n`) ?? []),
    showId ? `\nItem ID: ${entry.id}\n` : "",
    `\n${itemFacts(entry, packageDetails ? [] : (sources.get(entry.id) ?? []))}`,
    collections === undefined || collections.length === 0
      ? ""
      : `- Collections: ${collections.join(", ")}\n`,
    textSection("Description", entry.description),
    section("Content", content),
    textSection("Usage", entry.usage),
    textSection("Scope", entry.scope),
    textSection("Compatibility", entry.compatibility),
    textSection("Notes", entry.notes),
    ...(packageDetails?.sections ?? []),
  ].join("");
};

export const itemSources = (records: ExportRecords) =>
  groupBy(records.sources, ({ itemId }) => itemId);

export const assetPaths = (records: ExportRecords) =>
  new Map(records.assets.map(({ id, path }) => [id, path]));

export const missingAssetsMarkdown = (
  assets: Pick<ExportRecords["assets"][number], "filename" | "path">[]
) =>
  assets.length > 0
    ? section(
        "Missing files",
        `These original files were unavailable when this archive was created. Their metadata is in [manifest.json](manifest.json).\n\n${assets
          .map(
            ({ filename, path }) => `- ${singleLine(filename)} · \`${path}\``
          )
          .join("\n")}`
      )
    : "";

export const listSection = (label: string, entries: string[]) =>
  section(label, entries.map((entry) => `- ${entry}`).join("\n"));

export const libraryMarkdown = function* libraryMarkdown(
  manifest: Omit<ExportRecords, "collections" | "items"> & {
    collections: (ExportCollection & { markdownPath: string })[];
    items: (ExportItem & { markdownPath: string })[];
  },
  missingAssets: Parameters<typeof missingAssetsMarkdown>[0]
) {
  const libraryIndex = [
    "# Library export",
    "Open [manifest.json](manifest.json) for the Collection tree, Memberships, Relationships, and full metadata. Original files are under `assets/`.",
    missingAssetsMarkdown(missingAssets).trim(),
    "## Collections",
    ...manifest.collections.map(
      ({ name, markdownPath }) => `- ${link(name, markdownPath)}`
    ),
    "## Items",
    ...manifest.items.map(
      ({ title, markdownPath, lifecycle }) =>
        `- ${link(title, markdownPath)} (${lifecycle})`
    ),
  ];
  yield {
    path: "README.md",
    text: `${libraryIndex.filter(Boolean).join("\n\n")}\n`,
  };

  const collections = new Map(
    manifest.collections.map((entry) => [entry.id, entry])
  );
  const items = new Map(manifest.items.map((entry) => [entry.id, entry]));
  const children = groupBy(manifest.collections, ({ parentId }) => parentId);
  const filed = groupBy(
    manifest.memberships,
    ({ collectionId }) => collectionId
  );
  const memberships = groupBy(manifest.memberships, ({ itemId }) => itemId);
  for (const entry of manifest.collections) {
    const parent =
      entry.parentId === null ? undefined : collections.get(entry.parentId);
    // From this file back to the archive root.
    const root = "../".repeat(entry.markdownPath.split("/").length - 1);
    yield {
      path: entry.markdownPath,
      text: [
        `# ${singleLine(entry.name)}\n`,
        parent
          ? `\nParent Collection: ${link(parent.name, `${root}${parent.markdownPath}`)}\n`
          : "",
        collectionGuidanceMarkdown(entry),
        listSection(
          "Collections",
          (children.get(entry.id) ?? []).map(({ name, markdownPath }) =>
            link(name, `${root}${markdownPath}`)
          )
        ),
        listSection(
          "Items",
          (filed.get(entry.id) ?? []).flatMap(({ itemId }) => {
            const item = items.get(itemId);
            return item
              ? [
                  `${link(item.title, `${root}${item.markdownPath}`)}${item.lifecycle === "active" ? "" : ` (${item.lifecycle})`}`,
                ]
              : [];
          })
        ),
      ].join(""),
    };
  }

  const assets = assetPaths(manifest);
  const sources = itemSources(manifest);
  for (const entry of manifest.items) {
    yield {
      path: entry.markdownPath,
      text: itemMarkdown(entry, assets, sources, {
        assetPrefix: "../",
        showId: false,
        collections: (memberships.get(entry.id) ?? []).flatMap(
          ({ collectionId }) => {
            const collection = collections.get(collectionId);
            return collection
              ? [link(collection.name, `../${collection.markdownPath}`)]
              : [];
          }
        ),
      }),
    };
  }
};
