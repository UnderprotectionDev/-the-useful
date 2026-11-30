import { z } from "zod";

export const collectionId = z.uuid();
export const collectionName = z.string().trim().normalize().min(1);
export const createCollectionInput = z.object({
  name: collectionName,
  parentId: collectionId.nullable(),
});

export const collectionSummary = z.object({
  id: collectionId,
  name: collectionName,
  parentId: collectionId.nullable(),
});
export type CollectionSummary = z.infer<typeof collectionSummary>;
