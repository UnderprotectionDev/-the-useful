import type { CollectionSummary } from "@/features/collections/schemas";

// From the Space down to the entry itself.
export const collectionLineage = (
  collections: CollectionSummary[],
  entry: CollectionSummary
): CollectionSummary[] => {
  const parent = collections.find(
    (candidate) => candidate.id === entry.parentId
  );
  return parent ? [...collectionLineage(collections, parent), entry] : [entry];
};

export const collectionPath = (
  collections: CollectionSummary[],
  entry: CollectionSummary
): string =>
  collectionLineage(collections, entry)
    .map(({ name }) => name)
    .join(" / ");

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
