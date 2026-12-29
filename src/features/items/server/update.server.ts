import { isDeepStrictEqual } from "node:util";

import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { withCaptureAssets } from "@/features/assets/public.server";
import { captureFileCountLimit } from "@/features/assets/schemas";
import { lockCollectionHierarchy } from "@/features/collections/public.server";
import type { ContentDocument } from "@/features/items/content/schema";
import { assetReferences } from "@/features/items/content/serialization";
import {
  contentDocument,
  sameContent,
} from "@/features/items/content/validation";
import { updateItemInput, updatedItem } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  currentItemAssets,
  replaceItemAssets,
  resolveContentAssets,
} from "./content-asset-records.server";
import { reconcileAgentContent } from "./content-origin.server";
import { checkRevision } from "./item-record.server";
import { syncItemSources } from "./stored-source.server";
import { updateVerification } from "./verification.server";

type PreparedAsset = Parameters<
  Parameters<typeof withCaptureAssets>[2]
>[1][number];

const attachmentCount = (document: ContentDocument) =>
  new Set(assetReferences(document).map(({ assetId }) => assetId)).size;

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
  persist: () => Promise<void>;
}) => {
  const current = await currentItemAssets(tx, id);
  const document = await resolveContentAssets(
    tx,
    ownerId,
    draft,
    byDraft,
    canonical
  );
  await persist();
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
    const {
      id,
      revision,
      content,
      sources,
      preserveVerification,
      reinstateVerificationRevision,
      ...fields
    } = input;
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const predicate = and(eq(item.id, id), eq(item.ownerId, ownerId));
    const [initial] = await db.select().from(item).where(predicate);
    const current = checkRevision(initial, revision);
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
    // A template-derived Item can already hold more files than ordinary Capture.
    // Without uploads, only files the Item already holds can be referenced, so
    // Undo can bring removed ones back.
    if (
      draft?.success &&
      files.length > 0 &&
      attachmentCount(draft.data) >
        Math.max(captureFileCountLimit, attachmentCount(current.content))
    ) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Invalid Content or attachments.",
      });
    }
    return await withCaptureAssets(
      ownerId,
      files.map(({ file }) => file),
      async (tx, prepared, persist) => {
        if (sources !== undefined || draft?.success) {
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
        const { changed: sourcesChanged, linked } = await syncItemSources(
          tx,
          id,
          sources,
          canonical.content,
          document
        );
        const validity = await updateVerification(tx, {
          canonical,
          fields,
          document,
          sourcesChanged,
          preserveVerification: preserveVerification === true,
          reinstateVerificationRevision,
        });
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
            validity,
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
          validity,
          linkedSources: linked,
          content: document,
          replacements: files.flatMap(({ assetId }, index) => {
            const stored = prepared[index];
            return stored
              ? [{ draftId: assetId, assetId: stored.assetId }]
              : [];
          }),
        };
      }
    );
  });
