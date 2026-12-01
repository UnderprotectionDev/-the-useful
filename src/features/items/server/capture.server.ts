import { ORPCError } from "@orpc/server";
import { sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemAsset, itemSource } from "@/db/schema/items";
import { withCaptureAssets } from "@/features/assets/public.server";
import { addInitialMemberships } from "@/features/collections/public.server";
import { fromLegacyContent } from "@/features/items/content/legacy";
import { assetReferences } from "@/features/items/content/serialization";
import { assertAllowedAssetReferences } from "@/features/items/content/validation";
import { duplicateSourceData } from "@/features/items/duplicate-source";
import { captureInput, capturedItem } from "@/features/items/schemas";
import type {
  CaptureContent,
  CaptureInput,
  StoredContent,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  enforceDuplicateSource,
  normalizeSourceUrl,
} from "./duplicate-source.server";
import { readLinkMetadata } from "./link-metadata.server";
import {
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";

const prepareSources = async (
  input: CaptureInput,
  content: CaptureContent[]
) => {
  const sources = [...(input.sources ?? [])];
  for (const entry of content) {
    if (
      entry.kind === "link" &&
      !sources.some((source) => source.url === entry.url)
    ) {
      sources.push({ url: entry.url });
    }
  }
  return await Promise.all(
    sources.map(async (source) => ({
      ...source,
      url: source.url ?? null,
      normalizedUrl:
        source.url === undefined ? null : normalizeSourceUrl(source.url),
      metadata:
        source.url === undefined ? {} : await readLinkMetadata(source.url),
    }))
  );
};

const publishCapture = async (
  ownerId: string,
  input: CaptureInput,
  content: StoredContent[],
  sources: Awaited<ReturnType<typeof prepareSources>>,
  persistAssets: (tx: DatabaseTransaction) => Promise<void>,
  preparedAssetIds: ReadonlySet<string>
) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db.transaction(async (tx) => {
    await enforceDuplicateSource(
      tx,
      ownerId,
      sources.flatMap((source) => (source.url === null ? [] : [source.url])),
      input.allowDuplicate
    );
    const document = fromLegacyContent(content);
    assertAllowedAssetReferences(document, preparedAssetIds);
    const id = crypto.randomUUID();
    const [created] = await tx
      .insert(item)
      .values({
        id,
        ownerId,
        title: input.title,
        content: document,
        notes: input.notes,
        itemType: input.itemType,
        stance: input.stance,
        tags: input.tags,
        // A new Item is unedited, so Updated starts at Created.
        updatedAt: sql`now()`,
      })
      .returning();
    if (!created) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const collectionIds = await addInitialMemberships(
      tx,
      ownerId,
      id,
      input.collectionIds
    );
    await persistAssets(tx);
    const assetIds = [
      ...new Set(assetReferences(document).map(({ assetId }) => assetId)),
    ];
    if (assetIds.length) {
      await tx
        .insert(itemAsset)
        .values(assetIds.map((assetId) => ({ itemId: id, assetId })));
    }
    const storedSources =
      sources.length === 0
        ? []
        : await tx
            .insert(itemSource)
            .values(
              sources.map((source) => ({
                ...source,
                id: crypto.randomUUID(),
                itemId: id,
              }))
            )
            .returning(storedSourceFields);
    return {
      ...created,
      origin: "user" as const,
      sources: storedSources.map(serializeStoredSource),
      content,
      collectionIds,
    };
  });
};

export const items = {
  capture: ownerProcedure
    .errors({ CONFLICT: { data: duplicateSourceData } })
    .input(captureInput)
    .output(capturedItem)
    .handler(async ({ input, context }) => {
      const ownerId = context.owner.id;
      const content = Array.isArray(input.content)
        ? input.content
        : [input.content];
      const sources = await prepareSources(input, content);
      const files = content.flatMap((entry) =>
        "file" in entry ? [entry.file] : []
      );
      return await withCaptureAssets(
        ownerId,
        files,
        async (prepared, persist) => {
          const assets = prepared.values();
          const stored = content.map((entry): StoredContent => {
            if (!("file" in entry)) {
              return entry;
            }
            const { value } = assets.next();
            if (!value) {
              throw new ORPCError("INTERNAL_SERVER_ERROR");
            }
            return {
              assetId: value.assetId,
              filename: value.filename,
              kind: value.kind,
              mediaType: value.mediaType,
              size: value.size,
              relativePath: entry.relativePath,
            };
          });
          return await publishCapture(
            ownerId,
            input,
            stored,
            sources,
            persist,
            new Set(prepared.map(({ assetId }) => assetId))
          );
        }
      );
    }),
};
