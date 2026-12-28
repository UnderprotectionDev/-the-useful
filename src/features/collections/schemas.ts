import { z } from "zod";

import { inputText, nameLengthLimit } from "@/lib/input-text";

export const collectionId = z.uuid();
export const collectionViews = ["list", "gallery"] as const;
export const collectionView = z.enum(collectionViews);
export type CollectionView = z.infer<typeof collectionView>;
export const setDefaultViewInput = z.object({
  id: collectionId,
  defaultView: collectionView,
});
export const collectionLookupName = inputText
  .trim()
  .normalize()
  .min(1, "Enter a name.");
export const collectionName = collectionLookupName.max(nameLengthLimit);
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
  name: collectionName.optional(),
});

const deleteCollectionImpact = z.object({
  descendantCount: z.int().nonnegative(),
  itemCount: z.int().nonnegative(),
});
export const deleteCollectionConsequences = deleteCollectionImpact.extend({
  otherCollections: z.int().nonnegative(),
  inbox: z.int().nonnegative(),
  archived: z.int().nonnegative(),
  trashed: z.int().nonnegative(),
});
export type CollectionDeletionConsequences = z.infer<
  typeof deleteCollectionConsequences
>;
export const deleteCollectionInput = deleteCollectionImpact.extend({
  id: collectionId,
});

export const collectionSummary = z.object({
  id: collectionId,
  name: collectionLookupName,
  parentId: collectionId.nullable(),
});
export type CollectionSummary = z.infer<typeof collectionSummary>;

export const collectionGuidance = z.object({
  purpose: inputText,
  description: inputText,
  notes: inputText,
  revision: z.int().nonnegative(),
});
export const getGuidanceInput = z.object({ id: collectionId });
export const guidanceFields = [
  { name: "purpose", label: "Purpose" },
  { name: "description", label: "Description" },
  { name: "notes", label: "Notes" },
] as const;

export const membershipInput = z.object({
  itemId: z.uuid(),
  collectionId,
});

export const addMembershipInput = membershipInput.extend({
  // Undo gives a removed Membership its place among the Item's paths back.
  addedAt: z.date().optional(),
});

export const membershipRemoval = addMembershipInput.extend({
  // False when the Membership was already gone.
  removed: z.boolean(),
});

export const membershipReference = z.object({
  collectionId,
  path: z.string(),
  // The Agent connection that created the Collection, if any.
  createdByConnectionId: z.string().optional(),
});
export type MembershipReference = z.infer<typeof membershipReference>;

// A selection is bounded so one atomic Membership write stays reasonable.
export const itemSelectionLimit = 5000;
const itemSelection = z
  .array(z.uuid())
  .min(1)
  .max(itemSelectionLimit)
  .refine((ids) => new Set(ids).size === ids.length, "Items must be unique.");
export const collectionItemsInput = z.object({
  itemIds: itemSelection,
  collectionId,
});
export const moveItemsInput = z
  .object({
    itemIds: itemSelection,
    fromCollectionId: collectionId,
    toCollectionId: collectionId,
  })
  .refine(
    ({ fromCollectionId, toCollectionId }) =>
      fromCollectionId !== toCollectionId,
    "Choose a different Collection."
  );
// The Memberships one move actually changed, so Undo restores exactly them.
export const itemMoveResult = z.object({
  fromCollectionId: collectionId,
  toCollectionId: collectionId,
  added: z.uuid().array().max(itemSelectionLimit),
  // `addedAt` gives each Membership its place among the Item's paths back.
  removed: z
    .object({ itemId: z.uuid(), addedAt: z.date() })
    .array()
    .max(itemSelectionLimit),
});
export type ItemMoveResult = z.infer<typeof itemMoveResult>;
