import { isDeepStrictEqual } from "node:util";

import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemRetainedAsset } from "@/db/schema/items";
import {
  retainedAssetMetadata,
  withCaptureAssets,
} from "@/features/assets/public.server";
import { lockCollectionHierarchy } from "@/features/collections/public.server";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  assetNodes,
  assetReferences,
  mapContentAssets,
} from "@/features/items/content/serialization";
import {
  contentDocument,
  sameContent,
} from "@/features/items/content/validation";
import { updateItemInput, updatedItem } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  currentItemAssets,
  replaceItemAssets,
} from "./content-asset-records.server";
import { reconcileAgentContent } from "./content-origin.server";
import { checkRevision } from "./item-record.server";
import { replaceItemSources } from "./stored-source.server";
import {
  retireCurrentVerification,
  shouldInvalidateVerification,
} from "./verification.server";

type PreparedAsset = Parameters<
  Parameters<typeof withCaptureAssets>[2]
>[0][number];

// Resolve every attachment in the submitted Content to stored metadata, then
// move removed attachments to the Item's retained files.
const reconcileContentAssets = async ({
  tx,
  ownerId,
  id,
  canonical,
  draft,
  byDraft,
  persist,
}: {
  tx: DatabaseTransaction;
  ownerId: string;
  id: string;
  canonical: typeof item.$inferSelect;
  draft: ContentDocument;
  byDraft: Map<string, PreparedAsset | undefined>;
  persist: (tx: DatabaseTransaction) => Promise<void>;
}) => {
  const existingIds = [
    ...new Set(assetReferences(draft).map(({ assetId }) => assetId)),
  ].filter((assetId) => !byDraft.has(assetId));
  const current = await currentItemAssets(tx, id);
  const retained = await tx
    .select({ assetId: itemRetainedAsset.assetId })
    .from(itemRetainedAsset)
    .where(eq(itemRetainedAsset.itemId, id));
  const allowed = new Set([
    ...current,
    ...retained.map(({ assetId }) => assetId),
  ]);
  if (existingIds.some((assetId) => !allowed.has(assetId))) {
    throw new ORPCError("BAD_REQUEST", {
      message: "An attachment is no longer available.",
    });
  }
  // The existing canonical Content also covers legacy assets whose
  // metadata predates the current storage inspector.
  const currentNodes = new Map(
    assetNodes(canonical.content).map(({ type, attrs }) => [
      attrs.assetId,
      { ...attrs, kind: type },
    ])
  );
  const existingMetadata = new Map(
    await Promise.all(
      existingIds.map(
        async (assetId) =>
          [
            assetId,
            currentNodes.get(assetId) ??
              (await retainedAssetMetadata(tx, ownerId, assetId)),
          ] as const
      )
    )
  );
  const document = contentDocument.parse({
    ...draft,
    doc: {
      ...draft.doc,
      content: draft.doc.content.map((node) =>
        mapContentAssets(node, (attachment) => {
          const stored =
            byDraft.get(attachment.attrs.assetId) ??
            existingMetadata.get(attachment.attrs.assetId);
          if (!stored) {
            throw new ORPCError("BAD_REQUEST", {
              message: "An attachment is no longer available.",
            });
          }
          return {
            type: stored.kind,
            attrs: {
              ...attachment.attrs,
              assetId: stored.assetId,
              filename: stored.filename,
              mediaType: stored.mediaType,
              size: stored.size,
            },
          };
        })
      ),
    },
  });
  await persist(tx);
  const refs = [
    ...new Set(assetReferences(document).map(({ assetId }) => assetId)),
  ];
  await replaceItemAssets(tx, id, current, refs);
  return document;
};

// Records when the owner marked the Item Reviewed; Raw clears it.
const reviewedAtChange = (
  previous: typeof item.$inferSelect.maturity,
  next: typeof item.$inferSelect.maturity | undefined
) =>
  next === undefined || next === previous
    ? {}
    : { reviewedAt: next === "reviewed" ? sql`clock_timestamp()` : null };

export const update = ownerProcedure
  .input(updateItemInput)
  .output(updatedItem)
  .handler(async ({ input, context }) => {
    const { id, revision, content, sources, preserveVerification, ...fields } =
      input;
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const predicate = and(eq(item.id, id), eq(item.ownerId, ownerId));
    const [initial] = await db.select().from(item).where(predicate);
    checkRevision(initial, revision);
    const draft =
      content === undefined
        ? undefined
        : contentDocument.safeParse(content.document);
    if (draft && !draft.success) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Invalid Content document structure.",
      });
    }
    const files = content?.files ?? [];
    return await withCaptureAssets(
      ownerId,
      files.map(({ file }) => file),
      async (prepared, persist) =>
        await db.transaction(async (tx) => {
          if (sources !== undefined) {
            await lockCollectionHierarchy(tx, ownerId);
          }
          const [entry] = await tx
            .select()
            .from(item)
            .where(predicate)
            .for("update");
          const canonical = checkRevision(entry, revision);
          const byDraft = new Map(
            files.map(({ assetId }, index) => [assetId, prepared[index]])
          );
          const document = draft?.success
            ? await reconcileContentAssets({
                tx,
                ownerId,
                id,
                canonical,
                draft: draft.data,
                byDraft,
                persist,
              })
            : undefined;
          const sourcesChanged =
            sources !== undefined &&
            (await replaceItemSources(tx, id, sources));
          const invalidated = shouldInvalidateVerification({
            canonical,
            fields,
            document,
            sourcesChanged,
            preserveVerification: preserveVerification === true,
          });
          if (invalidated) {
            await retireCurrentVerification(tx, id);
          }
          const previousFields: Record<string, unknown> = canonical;
          const ownerChangedItem =
            sourcesChanged ||
            (document !== undefined &&
              !sameContent(canonical.content, document)) ||
            Object.entries(fields).some(
              ([key, value]) =>
                value !== undefined &&
                !isDeepStrictEqual(value, previousFields[key])
            );
          const [saved] = await tx
            .update(item)
            .set({
              ...fields,
              ...(invalidated
                ? { validity: "needs-reverification" as const }
                : {}),
              ...(document === undefined ? {} : { content: document }),
              agentContentBlocks:
                document === undefined ||
                (canonical.agentContentBlocks.length === 0 &&
                  canonical.agentAssetIds.length === 0)
                  ? undefined
                  : reconcileAgentContent(canonical, document),
              agentTags:
                fields.tags === undefined || canonical.agentTags.length === 0
                  ? undefined
                  : canonical.agentTags.filter(
                      (tag) => fields.tags?.includes(tag) === true
                    ),
              agentEditLocked: ownerChangedItem ? true : undefined,
              ...reviewedAtChange(canonical.maturity, fields.maturity),
              revision: sql`${item.revision} + 1`,
              updatedAt: sql`clock_timestamp()`,
            })
            .where(predicate)
            .returning({ revision: item.revision });
          if (!saved) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return {
            revision: saved.revision,
            content: document,
            replacements: files.flatMap(({ assetId }, index) => {
              const stored = prepared[index];
              return stored
                ? [{ draftId: assetId, assetId: stored.assetId }]
                : [];
            }),
          };
        })
    );
  });
