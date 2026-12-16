import { z } from "zod";

import { textEncodingOf } from "@/features/assets/public";
import { logger } from "@/server/logger.server";
import { readStoredFilePrefix } from "@/server/storage/storage.server";

import { findCurrentItemAsset } from "./content-asset-records.server";

const frontmatterLimit = 16 * 1024;
const frontmatter =
  /^---[\t ]*\r?\n(?<yaml>[\s\S]*?)\r?\n---[\t ]*(?:\r?\n|$)/u;
const metadataText = z.string().trim().min(1).optional().catch(undefined);
const skillFrontmatter = z.object({
  description: metadataText,
  version: metadataText,
  metadata: z.object({ version: metadataText }).optional().catch(undefined),
});

const decodeFilePrefix = (bytes: Uint8Array) => {
  const { encoding, bom } = textEncodingOf(bytes);
  return new TextDecoder(encoding, { fatal: true }).decode(
    bytes.subarray(bom),
    {
      stream: bytes.length === frontmatterLimit,
    }
  );
};

export const readSkillMetadata = async (
  ownerId: string,
  itemId: string,
  assetId: string
) => {
  try {
    const asset = await findCurrentItemAsset(ownerId, itemId, assetId);
    if (!asset) {
      return null;
    }
    const bytes = await readStoredFilePrefix(asset.id, frontmatterLimit);
    const yaml = frontmatter.exec(decodeFilePrefix(bytes))?.groups?.yaml;
    if (yaml === undefined) {
      return null;
    }
    const parsed = skillFrontmatter.safeParse(Bun.YAML.parse(yaml));
    if (parsed.success) {
      const { description, metadata, version } = parsed.data;
      return { usage: description, version: metadata?.version ?? version };
    }
  } catch {
    logger.warn({
      operation: "read_skill_metadata",
      code: "SKILL_METADATA_UNAVAILABLE",
    });
  }
  return null;
};
