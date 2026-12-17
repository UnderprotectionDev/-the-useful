import { ORPCError } from "@orpc/server";
import { and, eq, inArray, ne, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { apikey } from "@/db/schema/auth";
import { collection } from "@/db/schema/collections";
import { item } from "@/db/schema/items";
import { connectionName } from "@/features/agent-access/schemas";
import {
  collectionGuidanceDetail,
  editableCollectionGuidance,
  updateGuidanceInput,
} from "@/features/collections/guidance-schemas";
import { getGuidanceInput } from "@/features/collections/schemas";
import {
  assetReferences,
  contentDocument,
  itemPreviewAssetId,
  originalText,
  readGalleryItemPreviews,
} from "@/features/items/public.server";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { collectionDatabase, guidanceFields } from "./collection-lookup.server";

const persistedGuidance = {
  ...guidanceFields,
  notesDocument: collection.notesDocument,
  noteItemIds: collection.noteItemIds,
};

const visibleNoteItems = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  ids: string[]
) => {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .select({
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      previewAssetId: itemPreviewAssetId(db, ownerId),
    })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        ne(item.lifecycle, "trashed"),
        inArray(item.id, ids)
      )
    );
  const previews = await readGalleryItemPreviews(
    db,
    ownerId,
    rows.map(({ id }) => id)
  );
  const byId = new Map(
    rows.map((row) => [
      row.id,
      { ...row, url: previews.find(({ id }) => id === row.id)?.url ?? null },
    ])
  );
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
};

const readGuidance = async (ownerId: string, id: string) =>
  await collectionDatabase().transaction(
    async (tx) => {
      const [result] = await tx
        .select({
          ...persistedGuidance,
          createdAt: collection.createdAt,
          origin: { connectionId: apikey.id, name: apikey.name },
        })
        .from(collection)
        .leftJoin(
          apikey,
          and(
            eq(apikey.id, collection.createdByConnectionId),
            eq(apikey.referenceId, ownerId)
          )
        )
        .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
      if (!result) {
        throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
      }
      const { origin, createdAt, notesDocument, noteItemIds, ...guidance } =
        result;
      const noteItems = await visibleNoteItems(tx, ownerId, noteItemIds);
      return {
        ...guidance,
        ...(notesDocument === null ? {} : { notesDocument }),
        ...(noteItems.length === 0
          ? {}
          : { noteItemIds: noteItems.map((entry) => entry.id) }),
        noteItems,
        createdAt: createdAt?.toISOString() ?? null,
        origin: origin
          ? { ...origin, name: connectionName(origin.name) }
          : undefined,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );

export const getGuidance = ownerProcedure
  .input(getGuidanceInput)
  .output(collectionGuidanceDetail)
  .handler(
    async ({ context, input }) => await readGuidance(context.owner.id, input.id)
  );

export const updateGuidance = ownerProcedure
  .input(updateGuidanceInput)
  .output(editableCollectionGuidance)
  .handler(async ({ context, input }) => {
    const { id, revision, purpose, description, notesDocument, noteItemIds } =
      input;
    const ownerId = context.owner.id;
    if (
      notesDocument &&
      (!contentDocument.safeParse(notesDocument).success ||
        assetReferences(notesDocument).length > 0)
    ) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Unable to save this Notes document.",
      });
    }
    const notes = notesDocument ? originalText(notesDocument.doc) : input.notes;
    return await collectionDatabase().transaction(async (tx) => {
      if (noteItemIds !== undefined) {
        const references = await visibleNoteItems(tx, ownerId, noteItemIds);
        if (references.length !== noteItemIds.length) {
          throw new ORPCError("BAD_REQUEST", {
            message: "A linked Item is no longer available.",
          });
        }
      }
      const [updated] = await tx
        .update(collection)
        .set({
          purpose,
          description,
          notes,
          notesDocument:
            notesDocument === undefined
              ? sql`CASE WHEN ${collection.notes} = ${notes} THEN ${collection.notesDocument} ELSE NULL END`
              : notesDocument,
          noteItemIds,
          guidanceRevision: sql`${collection.guidanceRevision} + 1`,
        })
        .where(
          and(
            eq(collection.ownerId, ownerId),
            eq(collection.id, id),
            eq(collection.guidanceRevision, revision)
          )
        )
        .returning(persistedGuidance);
      if (!updated) {
        const [found] = await tx
          .select({ id: collection.id })
          .from(collection)
          .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
        if (!found) {
          throw new ORPCError("NOT_FOUND", {
            message: "Collection not found.",
          });
        }
        throw new ORPCError("CONFLICT", {
          message: "Guidance changed in another session.",
        });
      }
      const {
        notesDocument: savedDocument,
        noteItemIds: savedItems,
        ...saved
      } = updated;
      return {
        ...saved,
        ...(savedDocument === null ? {} : { notesDocument: savedDocument }),
        ...(savedItems.length === 0 ? {} : { noteItemIds: savedItems }),
      };
    });
  });
