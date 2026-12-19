import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { collectionPath } from "@/features/collections/public";
import type { SearchResult, WebSearchInput } from "@/features/search/schemas";
import { rpcQuery } from "@/lib/orpc/query";

import { SearchFilters, SearchHistory, SearchScope } from "./search-filters";

export const PaletteSearchControls = ({
  input,
  update,
  onClearFilters,
  onClearQuery,
  disabled,
  facets,
}: {
  input: WebSearchInput;
  update: (patch: Partial<WebSearchInput>) => void;
  onClearFilters: () => void;
  onClearQuery: () => void;
  disabled: boolean;
  facets?: SearchResult["facets"];
}) => {
  const { data: collections = [] } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const { data: origins = [] } = useQuery(
    rpcQuery.search.origins.queryOptions()
  );
  const collection = collections.find(({ id }) => id === input.collectionId);
  const path = collection && collectionPath(collections, collection);
  return (
    <>
      <div
        inert={disabled}
        className="col-span-full row-start-2 flex min-w-0 flex-wrap items-center gap-2 border-b border-border-raised px-3 pb-[7px] [&[inert]]:opacity-disabled"
      >
        <SearchScope
          compact
          input={input}
          update={update}
          collections={collections}
          path={path}
        />
        <SearchFilters
          compact
          input={input}
          update={update}
          collections={collections}
          origins={origins}
          path={path}
          facets={facets}
          onClear={onClearFilters}
        />
        <SearchHistory compact input={input} update={update} />
      </div>
      {input.query && !disabled && (
        <Button
          className="z-1 col-span-full row-start-1 mt-[14px] mr-[18px] self-start justify-self-end text-subtle-foreground"
          variant="ghost"
          size="icon-sm"
          aria-label="Clear search"
          onClick={onClearQuery}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </>
  );
};
