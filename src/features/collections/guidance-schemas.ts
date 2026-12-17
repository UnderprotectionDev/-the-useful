import { z } from "zod";

import {
  collectionGuidance,
  collectionId,
} from "@/features/collections/schemas";
import {
  contentDocumentShape,
  galleryItemPreview,
  itemSummary,
} from "@/features/items/schemas";

const itemIds = z
  .uuid()
  .array()
  .max(20)
  .refine((ids) => new Set(ids).size === ids.length);
const notesDocument = contentDocumentShape.nullable().optional();

const guidanceReference = itemSummary
  .pick({ id: true, title: true, itemType: true })
  .extend({
    previewAssetId: z.uuid().nullable(),
    url: galleryItemPreview.shape.url,
  });
export type GuidanceReference = z.infer<typeof guidanceReference>;

export const editableCollectionGuidance = collectionGuidance.extend({
  notesDocument,
  noteItemIds: itemIds.optional(),
});

export const collectionGuidanceDetail = editableCollectionGuidance.extend({
  createdAt: z.iso.datetime().nullable(),
  origin: z.object({ connectionId: z.string(), name: z.string() }).optional(),
  noteItems: guidanceReference.array(),
});
export type CollectionGuidanceDetail = z.infer<typeof collectionGuidanceDetail>;
export type EditableCollectionGuidance = z.infer<
  typeof editableCollectionGuidance
>;

export const updateGuidanceInput = editableCollectionGuidance.extend({
  id: collectionId,
});

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export const formatCollectionDate = (date: string | null) =>
  date === null ? undefined : dateFormat.format(new Date(date));
