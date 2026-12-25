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

// Every Collection under its parent, siblings in their given order.
export const collectionTree = (
  collections: CollectionSummary[]
): { entry: CollectionSummary; depth: number }[] => {
  const children = new Map<string | null, CollectionSummary[]>();
  for (const entry of collections) {
    const siblings = children.get(entry.parentId) ?? [];
    siblings.push(entry);
    children.set(entry.parentId, siblings);
  }
  const branch = (
    parentId: string | null,
    depth: number
  ): { entry: CollectionSummary; depth: number }[] =>
    (children.get(parentId) ?? []).flatMap((entry) => [
      { entry, depth },
      ...branch(entry.id, depth + 1),
    ]);
  return branch(null, 0);
};

// Collections a typed name finds, closest name first; a path alone comes last.
export const matchCollections = (
  collections: CollectionSummary[],
  search: string
): CollectionSummary[] => {
  const term = search.trim().toLowerCase();
  if (term === "") {
    return [];
  }
  const tiers: CollectionSummary[][] = [[], [], [], []];
  for (const { entry } of collectionTree(collections)) {
    const name = entry.name.toLowerCase();
    if (name === term) {
      tiers[0]?.push(entry);
    } else if (name.startsWith(term)) {
      tiers[1]?.push(entry);
    } else if (name.includes(term)) {
      tiers[2]?.push(entry);
    } else if (
      collectionPath(collections, entry).toLowerCase().includes(term)
    ) {
      tiers[3]?.push(entry);
    }
  }
  return tiers.flat();
};
