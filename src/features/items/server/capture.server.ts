import { ORPCError } from "@orpc/server";
import { sql } from "drizzle-orm";
import type { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemAsset, itemSource } from "@/db/schema/items";
import {
  persistCaptureAssets,
  publishAgentUpload,
  withCaptureAssets,
} from "@/features/assets/public.server";
import { addMemberships } from "@/features/collections/public.server";
import { fromLegacyContent } from "@/features/items/content/legacy";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  assetReferences,
  explicitLinks,
  mapContentAssets,
} from "@/features/items/content/serialization";
import {
  assertAllowedAssetReferences,
  contentDocument,
} from "@/features/items/content/validation";
import { duplicateSourceData } from "@/features/items/duplicate-source";
import { captureInput, capturedItem } from "@/features/items/schemas";
import type {
  CaptureInput,
  DocumentCapture,
  Origin,
  RelationshipInput,
  StoredContent,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import type { AgentCreateContent } from "./agent-create-input.server";
import {
  enforceDuplicateSource,
  normalizeSourceUrl,
} from "./duplicate-source.server";
import { readLinkMetadata } from "./link-metadata.server";
import { insertRelationship } from "./relationship-record.server";
import {
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";

interface AgentCaptureAttribution {
  connectionId: string;
  origin: Extract<Origin, `agent:${string}`>;
  description?: string;
  observation?: string;
  relationships?: Omit<RelationshipInput, "sourceItemId">[];
}

type CaptureFields = Omit<z.output<typeof captureInput>, "content">;

const prepareSources = async (
  input: Pick<CaptureInput, "sources">,
  links: string[]
) => {
  const sources = [...(input.sources ?? [])];
  for (const url of links) {
    if (!sources.some((source) => source.url === url)) {
      sources.push({ url });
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
  tx: DatabaseTransaction,
  ownerId: string,
  input: CaptureFields,
  document: ContentDocument,
  sources: Awaited<ReturnType<typeof prepareSources>>,
  persistAssets: (tx: DatabaseTransaction) => Promise<void>,
  preparedAssetIds: ReadonlySet<string>,
  agent?: AgentCaptureAttribution
) => {
  await enforceDuplicateSource(
    tx,
    ownerId,
    sources.flatMap((source) => (source.url === null ? [] : [source.url])),
    input.allowDuplicate
  );
  assertAllowedAssetReferences(document, preparedAssetIds);
  const assetIds = [
    ...new Set(assetReferences(document).map(({ assetId }) => assetId)),
  ];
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
      origin: agent?.origin,
      createdByConnectionId: agent?.connectionId,
      agentDescription: agent?.description,
      agentDescriptionOrigin:
        agent?.description === undefined ? undefined : agent.origin,
      agentObservation: agent?.observation,
      agentTags: agent === undefined ? undefined : input.tags,
      agentAssetIds: agent === undefined ? undefined : assetIds,
      agentContentBlocks:
        agent === undefined
          ? undefined
          : document.doc.content.map((_node, index) => index),
      // A new Item is unedited, so Updated starts at Created.
      updatedAt: sql`now()`,
    })
    .returning();
  if (!created) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  const collectionIds = await addMemberships(
    tx,
    ownerId,
    id,
    input.collectionIds
  );
  await persistAssets(tx);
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
  if (input.derivedFromItemId !== undefined) {
    await insertRelationship(tx, ownerId, {
      sourceItemId: id,
      targetItemId: input.derivedFromItemId,
      type: "derived from",
    });
  }
  for (const edge of agent?.relationships ?? []) {
    // The transaction connection serializes queries. Finish each edge before starting the next.
    // oxlint-disable-next-line no-await-in-loop
    await insertRelationship(tx, ownerId, { ...edge, sourceItemId: id }, agent);
  }
  return {
    ...created,
    sources: storedSources.map(serializeStoredSource),
    content: document,
    collectionIds,
  };
};

// The legacy input remains a boundary adapter for existing callers. Both
// inputs publish through the same versioned Content and asset preparation path.
const captureDocument = (
  content: z.output<typeof captureInput>["content"]
): DocumentCapture => {
  if ("document" in content) {
    return content;
  }
  const entries = Array.isArray(content) ? content : [content];
  const files: DocumentCapture["files"] = [];
  const stored = entries.map((entry): StoredContent => {
    if (!("file" in entry)) {
      return entry;
    }
    const { file, kind, relativePath } = entry;
    const assetId = crypto.randomUUID();
    files.push({ assetId, file });
    return {
      kind,
      assetId,
      filename: file.name,
      size: file.size,
      mediaType: file.type || "application/octet-stream",
      relativePath,
    };
  });
  return { document: fromLegacyContent(stored), files };
};

export const captureItem = async (
  ownerId: string,
  input: z.output<typeof captureInput>,
  agent?: AgentCaptureAttribution
) => {
  const { document: provisional, files } = captureDocument(input.content);
  const validated = contentDocument.safeParse(provisional);
  if (!validated.success) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Invalid Content document structure.",
    });
  }
  const draft = validated.data;
  const sources = await prepareSources(
    input,
    draft.doc.content.flatMap(explicitLinks)
  );
  return await withCaptureAssets(
    ownerId,
    files.map(({ file }) => file),
    async (prepared, persist) => {
      const byDraftId = new Map(
        files.map(({ assetId }, index) => [assetId, prepared[index]])
      );
      const document = contentDocument.parse({
        ...draft,
        doc: {
          ...draft.doc,
          content: draft.doc.content.map((node) =>
            mapContentAssets(node, (entry) => {
              const stored = byDraftId.get(entry.attrs.assetId);
              if (!stored) {
                throw new ORPCError("BAD_REQUEST");
              }
              return {
                type: stored.kind,
                attrs: {
                  assetId: stored.assetId,
                  filename: stored.filename,
                  mediaType: stored.mediaType,
                  size: stored.size,
                  relativePath: entry.attrs.relativePath,
                  alt: entry.attrs.alt,
                },
              };
            })
          ),
        },
      });
      const db = getDatabase();
      if (!db) {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      return await db.transaction(
        async (tx) =>
          await publishCapture(
            tx,
            ownerId,
            input,
            document,
            sources,
            persist,
            new Set(prepared.map(({ assetId }) => assetId)),
            agent
          )
      );
    }
  );
};

export const captureUploadedItem = async (
  ownerId: string,
  uploadBatchId: string,
  content: AgentCreateContent,
  input: CaptureFields,
  agent: AgentCaptureAttribution
) => {
  const sources = await prepareSources(
    input,
    content.flatMap((entry) => (entry.kind === "link" ? [entry.url] : []))
  );
  return await publishAgentUpload(
    { ownerId, connectionId: agent.connectionId },
    uploadBatchId,
    async (tx, attachments) => {
      const byId = new Map(
        attachments.map((attachment) => [attachment.assetId, attachment])
      );
      const referenced = new Set<string>();
      const entries = content.map((entry): StoredContent => {
        if (entry.kind !== "attachment") {
          return entry;
        }
        const stored = byId.get(entry.assetId);
        if (!stored || referenced.has(entry.assetId)) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Reference every file from this upload batch exactly once.",
          });
        }
        referenced.add(entry.assetId);
        const { assetId, kind, filename, size, mediaType, relativePath } =
          stored;
        return {
          assetId,
          kind,
          filename,
          size,
          mediaType,
          relativePath,
          alt: entry.alt,
        };
      });
      if (referenced.size !== byId.size) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Reference every file from this upload batch exactly once.",
        });
      }
      return await publishCapture(
        tx,
        ownerId,
        input,
        fromLegacyContent(entries),
        sources,
        async (transaction) => {
          await persistCaptureAssets(transaction, ownerId, attachments);
        },
        referenced,
        agent
      );
    }
  );
};

export const items = {
  capture: ownerProcedure
    .errors({ CONFLICT: { data: duplicateSourceData } })
    .input(captureInput)
    .output(capturedItem)
    .handler(async ({ input, context }) => ({
      ...(await captureItem(context.owner.id, input)),
      origin: "user" as const,
    })),
};
