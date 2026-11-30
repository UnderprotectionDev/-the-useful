import { z } from "zod";

export const collectionId = z.uuid();
const collectionName = z.string().trim().normalize().min(1, "Enter a name.");
export const createCollectionInput = z.object({
  name: collectionName,
  parentId: collectionId.nullable(),
});

export const renameCollectionInput = z.object({
  id: collectionId,
  name: collectionName,
});
export const moveCollectionInput = z.object({
  id: collectionId,
  parentId: collectionId.nullable(),
});

export const collectionSummary = z.object({
  id: collectionId,
  name: collectionName,
  parentId: collectionId.nullable(),
});
export type CollectionSummary = z.infer<typeof collectionSummary>;
