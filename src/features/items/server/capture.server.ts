import { ORPCError } from "@orpc/server";
import { and, eq, ne, sql } from "drizzle-orm";
import type { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemAsset, itemSource } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  persistCaptureAssets,
  publishAgentUpload,
  withCaptureAssets,
} from "@/features/assets/public.server";
import {
  addMemberships,
  lockCollectionHierarchy,
} from "@/features/collections/public.server";
import { fromLegacyContent } from "@/features/items/content/legacy";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  assetReferences,
  explicitLinks,
  mapContentAssets,
} from "@/features/items/content/serialization";
import { findSkillEntry } from "@/features/items/content/skill-entry";
import {
  assertAllowedAssetReferences,
  contentDocument,
} from "@/features/items/content/validation";
import { duplicateSourceData } from "@/features/items/duplicate-source";
import {
  captureRequest,
  capturedItem,
  linkMetadata,
  linkPreviewInput,
} from "@/features/items/schemas";
import type {
  CaptureInput,
  DocumentCapture,
  RelationshipInput,
  StoredContent,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { resolveAgentContent } from "./agent-content.server";
import type { AgentCreateContent } from "./agent-create-input.server";
import {
  enforceDuplicateSource,
  normalizeSourceUrl,
} from "./duplicate-source.server";
import { readLinkMetadata } from "./link-metadata.server";
import { insertRelationship } from "./relationship-record.server";
import type { AgentAttribution } from "./relationship-record.server";
import {
  appendLinkSources,
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";

interface AgentCaptureAttribution extends AgentAttribution {
  summary?: string;
  description?: string;
  observation?: string;
  relationships?: Omit<RelationshipInput, "sourceItemId">[];
}

type CaptureFields = Omit<z.output<typeof captureRequest>, "content">;

const prepareSources = async (
  input: Pick<CaptureInput, "sources">,
  links: string[]
) => {
  const sources = appendLinkSources(input.sources ?? [], links);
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

const readCapturedItem = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string
) => {
  const [existing] = await tx
    .select()
    .from(item)
    .where(
      and(eq(item.id, id), eq(item.ownerId, ownerId), eq(item.origin, "user"))
    )
    .for("no key update");
  if (!existing) {
    return null;
  }
  const sources = await tx
    .select(storedSourceFields)
    .from(itemSource)
    .where(eq(itemSource.itemId, id));
  const collections = await tx
    .select({ id: membership.collectionId })
    .from(membership)
    .where(eq(membership.itemId, id));
  return {
    ...existing,
    sources: sources.map(serializeStoredSource),
    collectionIds: collections.map((entry) => entry.id),
    replayed: true as const,
  };
};

const checkCaptureTarget = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: CaptureFields,
  sources: Awaited<ReturnType<typeof prepareSources>>
) => {
  const urls = sources.flatMap(({ url }) => (url === null ? [] : [url]));
  if (
    input.id !== undefined ||
    input.collectionIds.length > 0 ||
    urls.length > 0
  ) {
    await lockCollectionHierarchy(tx, ownerId);
  }
  if (input.id !== undefined) {
    const existing = await readCapturedItem(tx, ownerId, input.id);
    if (existing) {
      return existing;
    }
  }
  await enforceDuplicateSource(tx, ownerId, urls, input.allowDuplicate);
  return null;
};

// Any Revision of the template will do: the submitted document is the draft the
// user saw. The lock keeps the template outside Trash until the Item exists.
const lockTemplate = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string | undefined
) => {
  if (id === undefined) {
    return;
  }
  const [template] = await tx
    .select({ id: item.id })
    .from(item)
    .where(
      and(
        eq(item.id, id),
        eq(item.ownerId, ownerId),
        eq(item.itemType, "Reusable Part"),
        ne(item.lifecycle, "trashed")
      )
    )
    .for("share");
  if (!template) {
    throw new ORPCError("NOT_FOUND", {
      message: "This template is no longer available.",
    });
  }
};

const insertOrigins = async (
  tx: DatabaseTransaction,
  ownerId: string,
  sourceItemId: string,
  input: CaptureFields
) => {
  for (const targetItemId of [
    input.derivedFromItemId,
    input.templateSourceItemId,
  ]) {
    if (targetItemId !== undefined) {
      // The transaction connection serializes queries.
      // oxlint-disable-next-line no-await-in-loop
      await insertRelationship(tx, ownerId, {
        sourceItemId,
        targetItemId,
        type: "derived from",
      });
    }
  }
};

const publishCapture = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: CaptureFields,
  document: ContentDocument,
  sources: Awaited<ReturnType<typeof prepareSources>>,
  persistAssets: () => Promise<void>,
  preparedAssetIds: ReadonlySet<string>,
  agent?: AgentCaptureAttribution
) => {
  const existing = await checkCaptureTarget(tx, ownerId, input, sources);
  if (existing) {
    return existing;
  }
  await lockTemplate(tx, ownerId, input.templateSourceItemId);
  assertAllowedAssetReferences(document, preparedAssetIds);
  const assetIds = [
    ...new Set(assetReferences(document).map(({ assetId }) => assetId)),
  ];
  const id = input.id ?? crypto.randomUUID();
  const [created] = await tx
    .insert(item)
    .values({
      id,
      ownerId,
      title: input.title,
      content: document,
      notes: input.notes,
      itemType:
        input.itemType ??
        (findSkillEntry(document) ? "Reusable Part" : undefined),
      stance: input.stance,
      tags: input.tags,
      origin: agent?.origin,
      createdByConnectionId: agent?.connectionId,
      agentDescription: agent?.description,
      agentDescriptionOrigin:
        agent?.description === undefined ? undefined : agent.origin,
      agentObservation: agent?.observation,
      ...(agent && {
        description: agent.summary,
        agentTitle: input.title,
        agentSummary: agent.summary,
        agentTags: input.tags,
        agentAssetIds: assetIds,
        agentContentBlocks: document.doc.content.map((_node, index) => index),
      }),
      // A new Item is unedited, so Updated starts at Created.
      updatedAt: sql`now()`,
    })
    .onConflictDoNothing({ target: item.id })
    .returning();
  if (!created) {
    throw new ORPCError("BAD_REQUEST", { message: "Item ID is unavailable." });
  }
  const collectionIds = await addMemberships(
    tx,
    ownerId,
    id,
    input.collectionIds
  );
  await persistAssets();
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
  await insertOrigins(tx, ownerId, id, input);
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
  content: z.output<typeof captureRequest>["content"]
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
  input: z.output<typeof captureRequest>,
  agent?: AgentCaptureAttribution
) => {
  const { id } = input;
  if (id !== undefined) {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const existing = await db.transaction(
      async (tx) => await readCapturedItem(tx, ownerId, id)
    );
    if (existing) {
      return existing;
    }
  }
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
    async (tx, prepared, persist) => {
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
      return await publishCapture(
        tx,
        ownerId,
        input,
        document,
        sources,
        persist,
        new Set(prepared.map(({ assetId }) => assetId)),
        agent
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
      const resolved = resolveAgentContent(content, attachments);
      if (!resolved) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Reference every file from this upload batch exactly once.",
        });
      }
      return await publishCapture(
        tx,
        ownerId,
        input,
        resolved.document,
        sources,
        async () => {
          await persistCaptureAssets(tx, ownerId, attachments);
        },
        new Set(resolved.assetIds),
        agent
      );
    }
  );
};

export const items = {
  // Reads the page behind a draft's link; best effort, nothing is stored.
  previewLink: ownerProcedure
    .input(linkPreviewInput)
    .output(linkMetadata)
    .handler(async ({ input }) => await readLinkMetadata(input.url)),
  capture: ownerProcedure
    .errors({ CONFLICT: { data: duplicateSourceData } })
    .input(captureRequest)
    .output(capturedItem)
    .handler(async ({ input, context }) => ({
      ...(await captureItem(context.owner.id, input)),
      origin: "user" as const,
    })),
};
