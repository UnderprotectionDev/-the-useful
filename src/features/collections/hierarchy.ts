import type { CollectionSummary } from "@/features/collections/schemas";

export const collectionPath = (
  collections: CollectionSummary[],
  entry: CollectionSummary
): string => {
  const parent = collections.find(
    (candidate) => candidate.id === entry.parentId
  );
  return parent
    ? `${collectionPath(collections, parent)} / ${entry.name}`
    : entry.name;
};

const isSelfOrDescendant = (
  collections: CollectionSummary[],
  entry: CollectionSummary,
  ancestorId: string
): boolean => {
  if (entry.id === ancestorId) {
    return true;
  }
  const parent = collections.find(
    (candidate) => candidate.id === entry.parentId
  );
  return parent ? isSelfOrDescendant(collections, parent, ancestorId) : false;
};

export const moveDestinations = (
  collections: CollectionSummary[],
  moved: CollectionSummary
) =>
  collections.filter(
    (entry) => !isSelfOrDescendant(collections, entry, moved.id)
  );
