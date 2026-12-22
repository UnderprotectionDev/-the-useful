import { mcp } from "@orpc/mcp";
import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import {
  persistCaptureAssets,
  publishAgentUpload,
} from "@/features/assets/public.server";
import type { UploadedAttachment } from "@/features/assets/schemas";
import {
  lockCollectionHierarchy,
  replaceMemberships,
} from "@/features/collections/public.server";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  assetNodes,
  contentFileNames,
} from "@/features/items/content/serialization";
import { sourceInput, updateItemInput } from "@/features/items/schemas";
import {
  agentCreateProcedure,
  hasReadScope,
} from "@/server/access/agent-procedure.server";

import { resolveAgentContent } from "./agent-content.server";
import {
  agentAnnotation,
  agentCreateItemInput,
  agentSummary,
} from "./agent-create-input.server";
import {
  currentItemAssets,
  replaceItemAssets,
} from "./content-asset-records.server";
import { syncItemSources } from "./stored-source.server";

const reviseItemInput = z.strictObject({
  id: z.uuid(),
  revision: updateItemInput.shape.revision,
  title: agentCreateItemInput.shape.title.optional(),
  summary: agentSummary.nullable().optional(),
  agentDescription: agentAnnotation.nullable().optional(),
  content: agentCreateItemInput.shape.content.optional(),
  tags: agentCreateItemInput.shape.tags,
  sources: z.array(sourceInput.strict()).max(20).optional(),
  collectionIds: agentCreateItemInput.shape.collectionIds,
  uploadBatchId: agentCreateItemInput.shape.uploadBatchId,
});

const addedFiles = (previous: ContentDocument, next: ContentDocument) => {
  const before = new Set(contentFileNames(previous));
  return [...new Set(contentFileNames(next))].filter(
    (name) => !before.has(name)
  );
};

export const reviseItemTool = agentCreateProcedure
  .meta(
    mcp.tool({
      description:
        "Revise an untouched Active Raw Item created by this Agent connection only on the user's explicit request. Supply the current Revision from create_item, read_item or revise_item. Omitted fields are preserved; a null summary removes it. Text Content with format markdown is read as Markdown. Provided Content, Tags, Sources and Memberships replace those lists. Use Collection IDs for existing destinations; an empty collectionIds list sends the Item to Inbox. If a name cannot be resolved to one Collection, ask the user for its ID. Existing attachments can be kept by including their current assetId as an attachment Content entry. To add or replace files, POST a complete batch to /api/agent/uploads with this connection, then include the uploadBatchId and reference every uploaded assetId exactly once in Content. For STALE_REVISION, read the Item again before deciding how to proceed. ITEM_LOCKED means Agent revisions are closed. For FILE_ERROR, check the attachments and upload a fresh complete batch if needed.",
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
    })
  )
  .errors({
    FILE_ERROR: {},
    FORBIDDEN: {},
    ITEM_LOCKED: {},
    STALE_REVISION: {},
  })
  .input(
    reviseItemInput.refine(
      ({ id: _id, revision: _revision, ...patch }) =>
        Object.values(patch).some((value) => value !== undefined),
      "Supply at least one field to revise."
    )
  )
  .output(reviseItemInput.pick({ id: true, revision: true }))
  .handler(async ({ input, context, errors }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const { ownerId, connectionId } = context;
    const {
      id,
      revision,
      content,
      sources,
      collectionIds,
      uploadBatchId,
      tags,
      agentDescription,
      summary,
      ...fields
    } = input;
    const canRead = hasReadScope(context.scopes);
    const predicate = and(
      eq(item.id, id),
      eq(item.ownerId, ownerId),
      canRead ? undefined : eq(item.createdByConnectionId, connectionId)
    );
    const requireEditable = async (tx: DatabaseTransaction) => {
      const [entry] = await tx
        .select()
        .from(item)
        .where(predicate)
        .for("update");
      if (!entry || entry.lifecycle === "trashed") {
        throw new ORPCError("NOT_FOUND", { message: "Item not found." });
      }
      if (
        entry.createdByConnectionId !== connectionId ||
        !entry.origin.startsWith("agent:")
      ) {
        if (!canRead) {
          throw new ORPCError("NOT_FOUND", { message: "Item not found." });
        }
        throw errors.FORBIDDEN({
          message:
            "Only the Agent connection that created this Item can revise it.",
        });
      }
      if (
        entry.agentEditLocked ||
        entry.lifecycle !== "active" ||
        entry.maturity !== "raw"
      ) {
        throw errors.ITEM_LOCKED({
          message: "This Item is closed to Agent revisions.",
        });
      }
      if (entry.revision !== revision) {
        throw errors.STALE_REVISION({
          message:
            "The Item Revision has changed. Read the current Item before revising it.",
        });
      }
      return entry;
    };

    const publish = async (
      tx: DatabaseTransaction,
      attachments: UploadedAttachment[]
    ) => {
      if (
        collectionIds !== undefined ||
        sources !== undefined ||
        content !== undefined
      ) {
        await lockCollectionHierarchy(tx, ownerId);
      }
      const entry = await requireEditable(tx);
      let document;
      let contributedAssets;
      if (content !== undefined) {
        const current = await currentItemAssets(tx, id);
        const available = new Set(current);
        const existing = assetNodes(entry.content)
          .filter(({ attrs }) => available.has(attrs.assetId))
          .map(({ type, attrs }) => ({
            kind: type,
            ...attrs,
            relativePath: attrs.relativePath ?? undefined,
            alt: attrs.alt ?? undefined,
          }));
        const resolved = resolveAgentContent(content, attachments, existing);
        if (!resolved) {
          throw errors.FILE_ERROR({
            message:
              "Reference each uploaded file exactly once, keep only current Item attachments, and use unique paths within the file size limit.",
          });
        }
        await persistCaptureAssets(tx, ownerId, attachments);
        await replaceItemAssets(tx, id, current, resolved.assetIds);
        ({ document } = resolved);
        // Retained files can be restored by the Owner with their original attribution.
        contributedAssets = [
          ...new Set([...entry.agentAssetIds, ...resolved.assetIds]),
        ];
      } else if (attachments.length > 0) {
        throw errors.FILE_ERROR({
          message:
            "Include Content referencing each uploaded file exactly once.",
        });
      }
      await syncItemSources(tx, id, sources, entry.content, document);
      if (collectionIds !== undefined) {
        await replaceMemberships(tx, ownerId, id, collectionIds);
      }
      const [saved] = await tx
        .update(item)
        .set({
          ...fields,
          ...(fields.title !== undefined && { agentTitle: fields.title }),
          ...(summary !== undefined && {
            description: summary,
            agentSummary: summary,
          }),
          ...(agentDescription !== undefined && {
            agentDescription,
            agentDescriptionOrigin:
              agentDescription === null
                ? null
                : (`agent:${context.connectionName}` as const),
          }),
          content: document,
          agentContentBlocks: document?.doc.content.map(
            (_node, index) => index
          ),
          agentAssetIds: contributedAssets,
          agentRevisedAt: sql`clock_timestamp()`,
          agentRevisionFiles:
            document === undefined ? [] : addedFiles(entry.content, document),
          tags,
          agentTags: tags,
          revision: sql`${item.revision} + 1`,
          updatedAt: sql`clock_timestamp()`,
        })
        .where(predicate)
        .returning({ id: item.id, revision: item.revision });
      if (!saved) {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      return saved;
    };

    if (uploadBatchId === undefined) {
      return await db.transaction(async (tx) => await publish(tx, []));
    }
    return await publishAgentUpload(
      { ownerId, connectionId },
      uploadBatchId,
      publish,
      {
        unavailable: async (tx) => {
          // A concurrent revision may already have consumed this batch.
          await requireEditable(tx);
          throw errors.FILE_ERROR({
            message:
              "Upload batch unavailable. Upload the complete file batch again.",
          });
        },
      }
    );
  });
