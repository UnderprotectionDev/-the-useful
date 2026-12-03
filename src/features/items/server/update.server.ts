import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import {
  item,
  itemAsset,
  itemRetainedAsset,
  itemSource,
} from "@/db/schema/items";
import {
  retainedAssetMetadata,
  withCaptureAssets,
} from "@/features/assets/public.server";
import {
  assetNodes,
  assetReferences,
  mapContentAssets,
} from "@/features/items/content/serialization";
import { contentDocument } from "@/features/items/content/validation";
import { updateItemInput, updatedItem } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { normalizeSourceUrl } from "./duplicate-source.server";

const checkRevision = (
  entry: typeof item.$inferSelect | undefined,
  revision: number
) => {
  if (!entry || entry.lifecycle === "trashed") {
    throw new ORPCError("NOT_FOUND", { message: "Item not found." });
  }
  if (entry.revision !== revision) {
    throw new ORPCError("CONFLICT", {
      message: "Item changed in another session. Reload before editing again.",
    });
  }
  return entry;
};

export const update = ownerProcedure
  .input(updateItemInput)
  .output(updatedItem)
  .handler(async ({ input, context }) => {
    const { id, revision, content, sources, ...fields } = input;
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
          const [entry] = await tx
            .select()
            .from(item)
            .where(predicate)
            .for("update");
          const canonical = checkRevision(entry, revision);
          const byDraft = new Map(
            files.map(({ assetId }, index) => [assetId, prepared[index]])
          );
          let document: typeof item.$inferSelect.content | undefined;
          if (draft?.success) {
            const existingIds = [
              ...new Set(
                assetReferences(draft.data).map(({ assetId }) => assetId)
              ),
            ].filter((assetId) => !byDraft.has(assetId));
            const current = await tx
              .select({ assetId: itemAsset.assetId })
              .from(itemAsset)
              .where(eq(itemAsset.itemId, id));
            const retained = await tx
              .select({ assetId: itemRetainedAsset.assetId })
              .from(itemRetainedAsset)
              .where(eq(itemRetainedAsset.itemId, id));
            const allowed = new Set(
              [...current, ...retained].map(({ assetId }) => assetId)
            );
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
            document = contentDocument.parse({
              ...draft.data,
              doc: {
                ...draft.data.doc,
                content: draft.data.doc.content.map((node) =>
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
            await tx.delete(itemAsset).where(eq(itemAsset.itemId, id));
            const refs = [
              ...new Set(
                assetReferences(document).map(({ assetId }) => assetId)
              ),
            ];
            const removed = current.filter(
              ({ assetId }) => !refs.includes(assetId)
            );
            if (removed.length > 0) {
              await tx
                .insert(itemRetainedAsset)
                .values(removed.map(({ assetId }) => ({ itemId: id, assetId })))
                .onConflictDoNothing();
            }
            if (refs.length > 0) {
              await tx
                .delete(itemRetainedAsset)
                .where(
                  and(
                    eq(itemRetainedAsset.itemId, id),
                    inArray(itemRetainedAsset.assetId, refs)
                  )
                );
              await tx
                .insert(itemAsset)
                .values(refs.map((assetId) => ({ itemId: id, assetId })));
            }
          }
          if (sources !== undefined) {
            const previous = await tx
              .select()
              .from(itemSource)
              .where(eq(itemSource.itemId, id));
            await tx.delete(itemSource).where(eq(itemSource.itemId, id));
            if (sources.length > 0) {
              await tx.insert(itemSource).values(
                sources.map((source) => ({
                  ...source,
                  id: crypto.randomUUID(),
                  itemId: id,
                  normalizedUrl:
                    source.url === undefined
                      ? null
                      : normalizeSourceUrl(source.url),
                  metadata:
                    previous.find(
                      (old) =>
                        source.url !== undefined && old.url === source.url
                    )?.metadata ?? {},
                }))
              );
            }
          }
          const [saved] = await tx
            .update(item)
            .set({
              ...fields,
              ...(document === undefined ? {} : { content: document }),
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
