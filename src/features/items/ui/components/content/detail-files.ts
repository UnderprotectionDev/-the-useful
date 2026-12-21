import { isTextMediaType } from "@/features/assets/public";
import type {
  AssetAttributes,
  ContentDocument,
  ContentNode,
} from "@/features/items/content/schema";
import {
  contentFilePresentation,
  originalText,
} from "@/features/items/content/serialization";
import type { ItemDetail } from "@/features/items/schemas";

import { languageNames } from "./file-language";

export const formatBytes = (size: number) => {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
};

const encodedLength = (text: string) => new TextEncoder().encode(text).length;

// Stored files that hold the text of a code block beside them (same name and
// size, give or take a final newline). The code block already shows and
// copies that text, so the reading view lists the file only once, under
// Stored files.
export const codeBlockFiles = (document: ContentDocument) => {
  const blocks = document.doc.content ?? [];
  const code = blocks.flatMap((node) =>
    node.type === "codeBlock" &&
    node.attrs?.filename !== undefined &&
    node.attrs.filename !== null
      ? [
          {
            filename: node.attrs.filename,
            size: encodedLength(originalText(node)),
          },
        ]
      : []
  );
  return new Map(
    blocks.flatMap((node) =>
      node.type === "file" &&
      code.some(
        ({ filename, size }) =>
          filename === node.attrs.filename &&
          Math.abs(size - node.attrs.size) <= 1
      )
        ? [[node.attrs.filename, node.attrs] as const]
        : []
    )
  );
};

// How the reading view presents stored files. A files-only Item reads as its
// file tree. Mixed Content keeps its figures and file rows in place, and an
// Item with several pathed files also gets the tree (spec 25), whose rows
// replace those files' inline rows.
export const readingFiles = (
  detail: Pick<ItemDetail, "content" | "itemType" | "agentContributions">
) => {
  const presentation = contentFilePresentation(
    detail.content,
    detail.itemType === "Reusable Part",
    detail.agentContributions?.contentBlocks.length ?? 0
  );
  const { files, filesOnly } = presentation;
  const pathed = files.filter(({ attrs }) => Boolean(attrs.relativePath));
  // Loose top-level files read in place (Paper 14.5); folders need the tree.
  const several =
    pathed.length > 1 &&
    pathed.some(({ attrs }) => attrs.relativePath?.includes("/") === true)
      ? pathed
      : [];
  const tree = filesOnly ? files : several;
  const hidden = new Set([
    ...[...codeBlockFiles(detail.content).values()].map(
      ({ assetId }) => assetId
    ),
    ...(filesOnly
      ? []
      : tree.flatMap(({ type, attrs }) =>
          type === "file" ? [attrs.assetId] : []
        )),
  ]);
  return { ...presentation, tree, hidden };
};

// When every block is one Agent's, file headers name it instead of a label
// above each block (Paper 14.5): keyed by code filename or stored asset ID.
interface FileOrigins {
  name: string;
  // File key (code filename or asset ID) to the day it was added, if known.
  files: ReadonlyMap<string, string | undefined>;
  // The first stored text file opens; later ones start folded (Paper 14.5).
  firstStored?: string;
}
// When the Agent saved and last revised the Item, for file header dates.
export interface AgentFileDates {
  created: string;
  revision?: { at: string; files: string[] } | null;
}
export const shortDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export const allAgentBlocks = (
  blocks: ContentNode[],
  contribution: ItemDetail["agentContributions"]
) => {
  const agentBlocks = new Set(contribution?.contentBlocks);
  return (
    contribution !== undefined &&
    blocks.every((_node, index) => agentBlocks.has(index))
  );
};

export const fileOrigins = (
  document: ContentDocument,
  contribution: ItemDetail["agentContributions"],
  dates: AgentFileDates | undefined
): FileOrigins | undefined => {
  const blocks = document.doc.content ?? [];
  if (!contribution || !allAgentBlocks(blocks, contribution)) {
    return undefined;
  }
  const added = new Set(dates?.revision?.files);
  const day = (name: string) =>
    added.has(name) ? dates?.revision?.at : dates?.created;
  const files = new Map<string, string | undefined>();
  let firstStored: string | undefined;
  for (const node of blocks) {
    if (node.type === "codeBlock" && typeof node.attrs?.filename === "string") {
      files.set(node.attrs.filename, day(node.attrs.filename));
    } else if (node.type === "file" || node.type === "image") {
      files.set(
        node.attrs.assetId,
        day(node.attrs.relativePath ?? node.attrs.filename)
      );
      if (
        firstStored === undefined &&
        node.type === "file" &&
        isTextMediaType(node.attrs.mediaType)
      ) {
        firstStored = node.attrs.assetId;
      }
    }
  }
  return {
    name: contribution.origin.slice(contribution.origin.indexOf(":") + 1),
    files,
    firstStored,
  };
};

// "TypeScript · Codex · 3 Dec" for an Agent's stored file, as file headers
// show it; null when the Content mixes origins.
export const agentFileLabels = (
  detail: Pick<
    ItemDetail,
    "content" | "agentContributions" | "createdAt" | "agentRevision"
  >
) => {
  const origins = fileOrigins(detail.content, detail.agentContributions, {
    created: detail.createdAt,
    revision: detail.agentRevision,
  });
  return (attrs: AssetAttributes) => {
    if (origins?.files.has(attrs.assetId) !== true) {
      return null;
    }
    const extension = attrs.filename.split(".").at(-1) ?? "";
    const day = origins.files.get(attrs.assetId);
    return [
      languageNames.get(extension) ?? extension.toUpperCase(),
      origins.name,
      ...(day === undefined ? [] : [shortDay.format(new Date(day))]),
    ].join(" · ");
  };
};
