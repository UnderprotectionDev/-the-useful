import { toMarkdown } from "@/features/items/public.server";

import type { ExportManifest } from "./export-snapshot.server";

const escapeText = (value: string) =>
  value.replaceAll(/[\\`*_{}[\]<>#|~&!+=-]/gu, "\\$&");

const singleLine = (value: string) =>
  escapeText(value.replaceAll(/\s*\n\s*/gu, " "));

const link = (label: string, path: string) => `[${singleLine(label)}](${path})`;

const section = (label: string, text: string | null) =>
  text !== null && text !== "" ? `\n## ${label}\n\n${text}\n` : "";

const textSection = (label: string, text: string | null) =>
  section(label, text === null ? null : escapeText(text));

export const exportMarkdown = function* exportMarkdown(
  manifest: ExportManifest
) {
  const libraryIndex = [
    "# Library export",
    "Open [manifest.json](manifest.json) for the Collection tree, Memberships, Relationships, and full metadata. Original files are under `assets/`.",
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
  yield { path: "README.md", text: `${libraryIndex.join("\n\n")}\n` };

  const collections = new Map(
    manifest.collections.map((entry) => [entry.id, entry])
  );
  for (const {
    name,
    parentId,
    purpose,
    description,
    notes,
    markdownPath,
  } of manifest.collections) {
    const parent = parentId === null ? undefined : collections.get(parentId);
    yield {
      path: markdownPath,
      text: [
        `# ${singleLine(name)}\n`,
        parent
          ? `\nParent Collection: ${link(parent.name, `../${parent.markdownPath}`)}\n`
          : "",
        textSection("Purpose", purpose),
        textSection("Description", description),
        textSection("Notes", notes),
      ].join(""),
    };
  }

  const paths = new Map<string, string>(
    manifest.assets.map(({ id, path }) => [id, path])
  );
  for (const entry of manifest.items) {
    const content = toMarkdown(entry.content, (id) => {
      const path = paths.get(id);
      if (path === undefined) {
        throw new Error("An archived asset path is missing.");
      }
      return `../${path}`;
    });
    yield {
      path: entry.markdownPath,
      text: [
        `# ${singleLine(entry.title)}\n\nLifecycle: ${entry.lifecycle}\n`,
        textSection("Description", entry.description),
        section("Content", content),
        textSection("Usage", entry.usage),
        textSection("Scope", entry.scope),
        textSection("Compatibility", entry.compatibility),
        textSection("Notes", entry.notes),
      ].join(""),
    };
  }
};
