import { z } from "zod";

export const collectionId = z.uuid();
export const collectionViews = ["list", "gallery"] as const;
export const collectionView = z.enum(collectionViews);
export type CollectionView = z.infer<typeof collectionView>;
export const setDefaultViewInput = z.object({
  id: collectionId,
  defaultView: collectionView,
});
export const collectionName = z
  .string()
  .trim()
  .normalize()
  .min(1, "Enter a name.");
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

export const deleteCollectionImpact = z.object({
  descendantCount: z.int().nonnegative(),
  itemCount: z.int().nonnegative(),
});
export const deleteCollectionInput = deleteCollectionImpact.extend({
  id: collectionId,
});

export const packageSummary = z.object({
  activeItemCount: z.int().nonnegative(),
  archivedItemCount: z.int().nonnegative(),
});

export const collectionSummary = z.object({
  id: collectionId,
  name: collectionName,
  parentId: collectionId.nullable(),
});
export type CollectionSummary = z.infer<typeof collectionSummary>;

export const collectionGuidance = z.object({
  purpose: z.string(),
  description: z.string(),
  notes: z.string(),
  revision: z.int().nonnegative(),
});
export const collectionGuidanceDetail = collectionGuidance.extend({
  origin: z.object({ connectionId: z.string(), name: z.string() }).optional(),
});
export const getGuidanceInput = z.object({ id: collectionId });
export const updateGuidanceInput = collectionGuidance.extend({
  id: collectionId,
});
export type CollectionGuidance = z.infer<typeof collectionGuidance>;
export const guidanceFields = [
  { name: "purpose", label: "Purpose" },
  { name: "description", label: "Description" },
  { name: "notes", label: "Notes" },
] as const;

export const membershipInput = z.object({
  itemId: z.uuid(),
  collectionId,
});

export const membershipReference = z.object({
  collectionId,
  path: z.string(),
});
export type MembershipReference = z.infer<typeof membershipReference>;
