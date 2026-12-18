import { useQuery } from "@tanstack/react-query";

import { itemPageSize } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

export interface CollectionItemStep {
  itemId: string;
  page: number;
  title: string;
}

const pageQuery = (
  collectionId: string | undefined,
  page: number,
  enabled = true
) => ({
  ...rpcQuery.collections.listItems.queryOptions({
    input: { id: collectionId ?? "", page: Math.max(page, 0) },
  }),
  enabled: enabled && collectionId !== undefined,
});

const step = (
  entry: { id: string; title: string } | undefined,
  target: number
): CollectionItemStep | undefined =>
  entry && { itemId: entry.id, page: target, title: entry.title };

// Places an Item in the Collection's direct-Item order using the same bounded
// browse pages the Collection page shows; neighbours across a page edge load
// the adjacent page only when the Item sits on that edge. Without a
// Collection (an Inbox Item) nothing is read.
export const useCollectionItemSequence = (
  collectionId: string | undefined,
  page: number,
  itemId: string
) => {
  const current = useQuery(pageQuery(collectionId, page));
  const items = current.data?.items ?? [];
  const index = items.findIndex((entry) => entry.id === itemId);
  const found = index !== -1;
  const atStart = found && index === 0 && page > 0;
  const atEnd =
    found && index === items.length - 1 && current.data?.hasNext === true;
  const before = useQuery(pageQuery(collectionId, page - 1, atStart));
  const after = useQuery(pageQuery(collectionId, page + 1, atEnd));

  let previous: CollectionItemStep | undefined;
  let next: CollectionItemStep | undefined;
  if (found) {
    previous = atStart
      ? step(before.data?.items.at(-1), page - 1)
      : step(index > 0 ? items.at(index - 1) : undefined, page);
    next = atEnd
      ? step(after.data?.items.at(0), page + 1)
      : step(items.at(index + 1), page);
  }

  return {
    query: current,
    entry: found ? items.at(index) : undefined,
    preview: current.data?.gallery.find((entry) => entry.id === itemId),
    position: found ? page * itemPageSize + index + 1 : undefined,
    total: current.data?.overview.directItems,
    previous,
    next,
  };
};
