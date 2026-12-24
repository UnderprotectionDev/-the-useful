import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows } from "@/db/json-rows.server";
import { item, itemAsset, itemRegionComment } from "@/db/schema/items";
import { hasValidatedImageMetadata } from "@/features/assets/public.server";
import { assetNodes } from "@/features/items/content/serialization";
import {
  deletedRegionComment,
  itemDetail,
  regionComment,
} from "@/features/items/schemas";
import type { ContentDocument } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { findCurrentItemAsset } from "./content-asset-records.server";
import { checkRevision, recordOwnerItemChange } from "./item-record.server";

export const currentImageIds = (content: ContentDocument) =>
  assetNodes(content).flatMap(({ type, attrs }) =>
    type === "image" ? [attrs.assetId] : []
  );

export const commentFields = {
  id: itemRegionComment.id,
  assetId: itemRegionComment.assetId,
  text: itemRegionComment.text,
  x: itemRegionComment.x,
  y: itemRegionComment.y,
  width: itemRegionComment.width,
  height: itemRegionComment.height,
};

export const asRegionComment = ({
  id,
  assetId,
  text,
  ...region
}: Pick<
  typeof itemRegionComment.$inferSelect,
  keyof typeof commentFields
>) => ({ id, assetId, text, region });

export const regionCommentSnapshot = (
  db: Pick<DatabaseTransaction, "select">,
  itemId: string,
  imageIds: SQL
) =>
  jsonRows(
    db
      .select(commentFields)
      .from(itemRegionComment)
      .innerJoin(
        itemAsset,
        and(
          eq(itemAsset.itemId, itemRegionComment.itemId),
          eq(itemAsset.assetId, itemRegionComment.assetId)
        )
      )
      .where(
        and(
          eq(itemRegionComment.itemId, itemId),
          sql`${itemRegionComment.assetId} = ANY(${imageIds})`
        )
      )
      .orderBy(itemRegionComment.createdRevision),
    commentFields
  );

const commentTarget = z.strictObject({
  itemId: z.uuid(),
  assetId: regionComment.shape.assetId,
  revision: itemDetail.shape.revision,
});

// Comments change only at the current Revision and on a current image.
const lockCommentedImage = async (
  tx: DatabaseTransaction,
  ownerId: string,
  { itemId, assetId, revision }: z.infer<typeof commentTarget>
) => {
  const [entry] = await tx
    .select({
      revision: item.revision,
      lifecycle: item.lifecycle,
      content: item.content,
    })
    .from(item)
    .where(and(eq(item.id, itemId), eq(item.ownerId, ownerId)))
    .for("update");
  const current = checkRevision(entry, revision);
  const image = await findCurrentItemAsset(ownerId, itemId, assetId, tx);
  if (
    !image ||
    !hasValidatedImageMetadata(image) ||
    !currentImageIds(current.content).includes(assetId)
  ) {
    throw new ORPCError("NOT_FOUND", {
      message: "Image not found on this Item.",
    });
  }
};

export const saveRegionComment = ownerProcedure
  .input(
    commentTarget.extend({
      commentId: regionComment.shape.id.optional(),
      // Sent by Undo to put a deleted comment back in its place.
      createdRevision: deletedRegionComment.shape.createdRevision.optional(),
      region: regionComment.shape.region,
      text: regionComment.shape.text,
    })
  )
  .output(regionComment)
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const { itemId, assetId, revision, commentId, region, text } = input;
    return await db.transaction(async (tx) => {
      await lockCommentedImage(tx, ownerId, input);
      const values = { ...region, text };
      const [saved] =
        commentId === undefined
          ? await tx
              .insert(itemRegionComment)
              .values({
                ...values,
                itemId,
                assetId,
                id: crypto.randomUUID(),
                createdRevision: input.createdRevision ?? revision + 1,
              })
              .returning(commentFields)
          : await tx
              .update(itemRegionComment)
              .set(values)
              .where(
                and(
                  eq(itemRegionComment.id, commentId),
                  eq(itemRegionComment.itemId, itemId),
                  eq(itemRegionComment.assetId, assetId)
                )
              )
              .returning(commentFields);
      if (!saved) {
        throw new ORPCError("NOT_FOUND", {
          message: "Comment not found on this image.",
        });
      }
      await recordOwnerItemChange(tx, ownerId, itemId);
      return asRegionComment(saved);
    });
  });

export const deleteRegionComment = ownerProcedure
  .input(commentTarget.extend({ commentId: regionComment.shape.id }))
  .output(deletedRegionComment)
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const { itemId, assetId, commentId } = input;
    return await db.transaction(async (tx) => {
      await lockCommentedImage(tx, ownerId, input);
      const [deleted] = await tx
        .delete(itemRegionComment)
        .where(
          and(
            eq(itemRegionComment.id, commentId),
            eq(itemRegionComment.itemId, itemId),
            eq(itemRegionComment.assetId, assetId)
          )
        )
        .returning({
          ...commentFields,
          createdRevision: itemRegionComment.createdRevision,
        });
      if (!deleted) {
        throw new ORPCError("NOT_FOUND", {
          message: "Comment not found on this image.",
        });
      }
      await recordOwnerItemChange(tx, ownerId, itemId);
      const { createdRevision, ...comment } = deleted;
      return { ...asRegionComment(comment), createdRevision };
    });
  });
