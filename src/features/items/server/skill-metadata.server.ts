import { z } from "zod";

import { textEncodingOf } from "@/features/assets/public";
import { logger } from "@/server/logger.server";
import { openStoredFile } from "@/server/storage/storage.server";

import { findCurrentItemAsset } from "./agent-asset.server";

const frontmatterLimit = 16 * 1024;
const frontmatter =
  /^---[\t ]*\r?\n(?<yaml>[\s\S]*?)\r?\n---[\t ]*(?:\r?\n|$)/u;
const metadataText = z.string().trim().min(1).optional().catch(undefined);
const skillFrontmatter = z.object({
  description: metadataText,
  version: metadataText,
  metadata: z.object({ version: metadataText }).optional().catch(undefined),
});

const readFilePrefix = async (file: ReadableStream<Uint8Array>) => {
  const bytes = new Uint8Array(frontmatterLimit);
  let offset = 0;
  for await (const chunk of file) {
    const part = chunk.subarray(0, frontmatterLimit - offset);
    bytes.set(part, offset);
    offset += part.length;
    if (offset === frontmatterLimit) {
      break;
    }
  }
  const { encoding, bom } = textEncodingOf(bytes);
  return new TextDecoder(encoding, { fatal: true }).decode(
    bytes.subarray(bom, offset),
    {
      stream: offset === frontmatterLimit,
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
    const file = asset && (await openStoredFile(asset.id));
    if (!file) {
      return null;
    }
    const yaml = frontmatter.exec(await readFilePrefix(file))?.groups?.yaml;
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
