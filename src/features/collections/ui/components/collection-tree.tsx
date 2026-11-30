import { Link } from "@tanstack/react-router";

import type { CollectionSummary } from "@/features/collections/schemas";

export const CollectionTree = ({
  collections,
  parentId = null,
}: {
  collections: CollectionSummary[];
  parentId?: string | null;
}) => {
  const children = collections.filter((entry) => entry.parentId === parentId);
  if (!children.length) {
    return null;
  }
  return (
    <ul className="space-y-2 border-l pl-4">
      {children.map((entry) => (
        <li key={entry.id}>
          <Link
            to="/collections/$collectionId"
            params={{ collectionId: entry.id }}
            className="break-words underline-offset-4 hover:underline"
            activeProps={{ className: "font-semibold underline" }}
          >
            {entry.name}
          </Link>
          <CollectionTree collections={collections} parentId={entry.id} />
        </li>
      ))}
    </ul>
  );
};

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
