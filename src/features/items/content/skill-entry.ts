import { isTextMediaType } from "@/features/assets/public";

import type { AssetAttributes, ContentDocument } from "./schema";
import { assetNodes } from "./serialization";

export const assetPath = ({ relativePath, filename }: AssetAttributes) =>
  relativePath ?? filename;

export const findSkillEntry = (document: ContentDocument) => {
  let entry: { entryAssetId: string; entryPath: string; depth: number } | null =
    null;
  let ambiguous = false;
  for (const { type, attrs } of assetNodes(document)) {
    const entryPath = assetPath(attrs);
    const segments = entryPath.split("/");
    if (
      type !== "file" ||
      segments.at(-1) !== "SKILL.md" ||
      !isTextMediaType(attrs.mediaType)
    ) {
      continue;
    }
    const depth = segments.length;
    if (entry === null || depth < entry.depth) {
      entry = { entryAssetId: attrs.assetId, entryPath, depth };
      ambiguous = false;
    } else if (
      depth === entry.depth &&
      (entry.entryPath !== entryPath || entry.entryAssetId !== attrs.assetId)
    ) {
      ambiguous = true;
    }
  }
  if (entry && !ambiguous) {
    return { entryAssetId: entry.entryAssetId, entryPath: entry.entryPath };
  }
  return null;
};
