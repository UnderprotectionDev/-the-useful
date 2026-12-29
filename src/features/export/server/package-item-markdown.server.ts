import nodePath from "node:path";

import { assetNodes } from "@/features/items/public.server";
import { formatOrigin, relationshipLabel } from "@/features/items/schemas";

import {
  groupBy,
  link,
  listSection,
  section,
  singleLine,
} from "./export-markdown.server";
import type { ExportItem, ExportRecords } from "./export-snapshot.server";

type PackageItem = ExportItem & { markdownPath: string };

interface PackageRelationship {
  itemId: string;
  other: PackageItem;
  relationship: ExportRecords["relationships"][number];
}

export const packageRelationships = ({
  items,
  relationships,
}: {
  items: PackageItem[];
  relationships: ExportRecords["relationships"];
}) => {
  const included = new Map(items.map((entry) => [entry.id, entry]));
  return groupBy(
    relationships.flatMap((relationship): PackageRelationship[] => {
      const source = included.get(relationship.sourceItemId);
      const target = included.get(relationship.targetItemId);
      if (!(source && target)) {
        return [];
      }
      return [
        { itemId: source.id, other: target, relationship },
        { itemId: target.id, other: source, relationship },
      ];
    }),
    ({ itemId }) => itemId
  );
};

export const relationshipMarkdown = (
  entry: ExportItem,
  folder: string,
  relationships: PackageRelationship[]
) => {
  const rows = relationships.map(({ other, relationship }) => {
    const label = relationshipLabel(entry.id, relationship);
    const href = nodePath.posix.relative(
      `/${folder}`,
      `/${other.markdownPath}`
    );
    const origin = relationship.origin.startsWith("agent:")
      ? ` · Added by ${singleLine(formatOrigin(relationship.origin))}`
      : "";
    return {
      text: `${label}: ${link(other.title, href)}${origin}`,
      successor:
        relationship.type === "supersedes" &&
        relationship.targetItemId === entry.id,
    };
  });
  const notices = rows
    .filter(({ successor }) => successor)
    .map(({ text }) => text);
  if (entry.validity === "deprecated") {
    notices.push("Deprecated");
  }
  return {
    notices,
    sections: [
      listSection(
        "Relationships",
        rows.map(({ text }) => text)
      ),
    ],
  };
};

const literalText = (value: string) =>
  singleLine(value.replaceAll("\r", "\n")).replaceAll(
    /(?:https?:|www\.|@)/giu,
    (match) => `${match.slice(0, -1)}\\${match.slice(-1)}`
  );

const fields = (values: Record<string, string | null | undefined>) =>
  Object.entries(values)
    .flatMap(([label, value]) =>
      typeof value !== "string" || value.trim() === ""
        ? []
        : [`${label}: ${literalText(value)}`]
    )
    .join(" · ");

export const evidenceMarkdown = (
  sources: ExportRecords["sources"],
  verifications: ExportRecords["verifications"]
) => {
  const sourcesText = sources.map(({ url, project, commit, document }) =>
    fields({ URL: url, Project: project, Commit: commit, Document: document })
  );
  const current: string[] = [];
  const history: string[] = [];
  for (const evidence of verifications) {
    const row = fields({
      Scope: evidence.scope,
      Version: evidence.version,
      Conditions: evidence.conditions,
      Date: evidence.date,
      Notes: evidence.notes,
      Origin: formatOrigin(evidence.origin),
      "Moved to history": evidence.retiredAt?.toISOString(),
    });
    (evidence.retiredAt === null ? current : history).push(row);
  }
  return [
    listSection("Sources", sourcesText.filter(Boolean)),
    listSection("Verification", current),
    listSection("Verification history", history),
  ];
};

const percentage = (value: number) =>
  `${Number((value * 100).toPrecision(15))}%`;

export const regionCommentsMarkdown = (
  entry: ExportItem,
  assets: Map<string, string>,
  assetPrefix: string,
  comments: ExportRecords["regionComments"]
) => {
  const currentImages = new Map(
    assetNodes(entry.content).flatMap(({ type, attrs }) =>
      type === "image" ? [[attrs.assetId, attrs.filename] as const] : []
    )
  );
  const groups = groupBy(comments, ({ assetId }): string => assetId);
  const images = [...currentImages].flatMap(([id, filename]) => {
    const regions = groups.get(id);
    if (!regions) {
      return [];
    }
    const path = assets.get(id);
    if (path === undefined) {
      throw new Error("An archived image path is missing.");
    }
    return [
      [
        `### ${link(filename, `${assetPrefix}${path}`)} · \`${path}\``,
        "",
        ...regions.map(
          ({ region: { x, y, width, height }, text }) =>
            `- Left: ${percentage(x)}, Top: ${percentage(y)}, Width: ${percentage(width)}, Height: ${percentage(height)}\n  Comment: ${literalText(text)}`
        ),
      ].join("\n"),
    ];
  });
  return section("Region comments", images.join("\n\n"));
};
