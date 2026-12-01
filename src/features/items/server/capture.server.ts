import { ORPCError } from "@orpc/server";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemContent, itemSource } from "@/db/schema/items";
import { withCaptureAssets } from "@/features/assets/public.server";
import { addInitialMemberships } from "@/features/collections/public.server";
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
  persistAssets: (tx: DatabaseTransaction) => Promise<void>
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
    const id = crypto.randomUUID();
    const [created] = await tx
      .insert(item)
      .values({
        id,
        ownerId,
        title: input.title,
        notes: input.notes,
        itemType: input.itemType,
        stance: input.stance,
        tags: input.tags,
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
    const contents = await tx
      .insert(itemContent)
      .values(
        content.map((entry, position) => ({
          id: crypto.randomUUID(),
          itemId: id,
          position,
          content: entry,
          assetId: "assetId" in entry ? entry.assetId : null,
        }))
      )
      .returning({
        content: itemContent.content,
        position: itemContent.position,
      });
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
            .returning({
              url: itemSource.url,
              project: itemSource.project,
              commit: itemSource.commit,
              document: itemSource.document,
              metadata: itemSource.metadata,
            });
    return {
      ...created,
      origin: "user" as const,
      sources: storedSources.map(
        ({ project, commit, document, ...source }) => ({
          ...source,
          ...(project === null ? {} : { project }),
          ...(commit === null ? {} : { commit }),
          ...(document === null ? {} : { document }),
        })
      ),
      content: contents.map((entry) => entry.content),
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
          return await publishCapture(ownerId, input, stored, sources, persist);
        }
      );
    }),
};
