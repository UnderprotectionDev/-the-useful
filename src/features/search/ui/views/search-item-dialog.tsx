import { useQuery } from "@tanstack/react-query";

import { ItemDialog } from "@/features/items/public";
import { searchQueryOptions } from "@/features/search/query-options";
import { hasSearchCriteria } from "@/features/search/schemas";
import type { WebSearchInput } from "@/features/search/schemas";

export const SearchItemDialog = ({
  input,
  itemId,
  onOpen,
}: {
  input: WebSearchInput;
  itemId: string | undefined;
  onOpen: (id: string | undefined) => void;
}) => {
  const results = useQuery({
    ...searchQueryOptions({
      ...input,
      presentation: true,
    }),
    enabled: itemId !== undefined && hasSearchCriteria(input),
  });
  const items = results.data?.items ?? [];
  const index = items.findIndex((entry) => entry.id === itemId);
  const step = (offset: number) => {
    const target = index === -1 ? undefined : items.at(index + offset);
    return index + offset >= 0 && target
      ? () => {
          onOpen(target.id);
        }
      : undefined;
  };
  return (
    <ItemDialog
      itemId={itemId}
      origin={<span className="text-foreground">Search</span>}
      pager={
        index === -1
          ? undefined
          : {
              name: "Items in these results",
              label: `${index + 1} of ${items.length}${results.data?.hasNext === true ? "+" : ""}`,
              previous: step(-1),
              next: step(1),
            }
      }
      onClose={() => {
        onOpen(undefined);
      }}
    />
  );
};
