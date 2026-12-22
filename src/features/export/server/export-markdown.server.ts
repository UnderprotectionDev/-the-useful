import { toMarkdown } from "@/features/items/public.server";

import type {
  ExportCollection,
  ExportItem,
  ExportRecords,
} from "./export-snapshot.server";

const escapeText = (value: string) =>
  value.replaceAll(/[\\`*_{}[\]<>#|~&!+=-]/gu, "\\$&");

export const singleLine = (value: string) =>
  escapeText(value.replaceAll(/\s*\n\s*/gu, " "));

// Package paths may contain spaces and parentheses, which end a link
// destination. Library export paths are IDs, which encoding leaves unchanged.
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

const section = (label: string, text: string | null) =>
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

// `assetPrefix` leads from the Markdown file to the archive root. Collection
// packages repeat an Item in several folders, so their copies show its ID.
export const itemMarkdown = (
  entry: ExportItem,
  assets: Map<string, string>,
  { assetPrefix, showId }: { assetPrefix: string; showId: boolean }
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
    showId ? `\nItem ID: ${entry.id}\n` : "",
    `\nLifecycle: ${entry.lifecycle}\n`,
    textSection("Description", entry.description),
    section("Content", content),
    textSection("Usage", entry.usage),
    textSection("Scope", entry.scope),
    textSection("Compatibility", entry.compatibility),
    textSection("Notes", entry.notes),
  ].join("");
};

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
  for (const entry of manifest.collections) {
    const parent =
      entry.parentId === null ? undefined : collections.get(entry.parentId);
    yield {
      path: entry.markdownPath,
      text: [
        `# ${singleLine(entry.name)}\n`,
        parent
          ? `\nParent Collection: ${link(parent.name, `../${parent.markdownPath}`)}\n`
          : "",
        collectionGuidanceMarkdown(entry),
      ].join(""),
    };
  }

  const assets = assetPaths(manifest);
  for (const entry of manifest.items) {
    yield {
      path: entry.markdownPath,
      text: itemMarkdown(entry, assets, {
        assetPrefix: "../",
        showId: false,
      }),
    };
  }
};
