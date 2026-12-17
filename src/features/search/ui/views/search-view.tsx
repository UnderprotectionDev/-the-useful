import { noop, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { searchQueryOptions } from "@/features/search/query-options";
import { hasSearchCriteria } from "@/features/search/schemas";
import type { SearchInput, SearchResult } from "@/features/search/schemas";
import { SearchFilters } from "@/features/search/ui/components/search-filters";
import {
  CollectionResults,
  ItemResults,
} from "@/features/search/ui/components/search-results";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";

const SearchEmpty = ({ initial }: { initial: boolean }) => (
  <Empty className="border bg-card">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Search aria-hidden="true" />
      </EmptyMedia>
      <EmptyTitle>{initial ? "Search your Library" : "No results"}</EmptyTitle>
      <EmptyDescription>
        {initial
          ? "Enter a query or choose Item filters to find relevant results."
          : "Try another query, widen the Collection scope, or clear filters."}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

const Results = ({
  result,
  invalidated,
  input,
  onPage,
  onOpenItem,
}: {
  result: UseQueryResult<SearchResult>;
  invalidated: boolean;
  input: SearchInput;
  onPage: (page: number) => void;
  onOpenItem?: (id: string) => void;
}) => {
  const hydrated = useHydrated();
  if (!hasSearchCriteria(input)) {
    return <SearchEmpty initial />;
  }
  if (result.isError) {
    return (
      <RetryAlert
        message="Unable to search. Check the scope or try again."
        onRetry={() => {
          result.refetch().catch(noop);
        }}
      />
    );
  }
  // Invalidated results can still exist in Query's cache while a refresh is
  // pending. Never present those rows as current (especially after Trash).
  if (result.isPending || (invalidated && result.fetchStatus !== "idle")) {
    return <output>Searching…</output>;
  }
  const { collections, items, hasNext } = result.data;
  return (
    <div className="space-y-5">
      {collections.length > 0 && <CollectionResults entries={collections} />}
      {items.length > 0 && <ItemResults entries={items} onOpen={onOpenItem} />}
      {items.length === 0 && collections.length === 0 && (
        <SearchEmpty initial={false} />
      )}
      {(input.page > 0 || hasNext) && (
        <nav
          aria-label="Search pagination"
          className="flex items-center justify-between gap-3"
        >
          <Button
            variant="outline"
            disabled={!hydrated || input.page === 0}
            onClick={() => {
              onPage(input.page - 1);
            }}
          >
            Previous
          </Button>
          <output className="text-sm text-muted-foreground">
            Page {input.page + 1}
          </output>
          <Button
            variant="outline"
            disabled={!hydrated || !hasNext}
            onClick={() => {
              onPage(input.page + 1);
            }}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
};

export const SearchView = ({
  input,
  update,
  onClear,
  onOpenItem,
}: {
  input: SearchInput;
  update: (patch: Partial<SearchInput>) => void;
  onClear: () => void;
  onOpenItem?: (id: string) => void;
}) => {
  const hydrated = useHydrated();
  const [draft, setDraft] = useState<{ query: string; value: string } | null>(
    null
  );
  const queryText = draft?.query === input.query ? draft.value : input.query;
  const options = searchQueryOptions(input);
  const result = useQuery({ ...options, enabled: hasSearchCriteria(input) });
  const invalidated = useIsInvalidated(options.queryKey);
  return (
    <section className="space-y-4">
      <Card className="gap-3 p-4">
        <search>
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setDraft(null);
              update({ query: queryText });
            }}
          >
            <label className="min-w-0 flex-1 space-y-1 text-sm font-medium">
              <span>Search Library</span>
              <Input
                type="search"
                value={queryText}
                maxLength={300}
                onChange={(event) => {
                  setDraft({ query: input.query, value: event.target.value });
                }}
                placeholder="Title, text, code, Tag, Source…"
                disabled={!hydrated}
              />
            </label>
            <Button type="submit" disabled={!hydrated}>
              <Search aria-hidden="true" /> Search
            </Button>
          </form>
        </search>
        <SearchFilters input={input} update={update} onClear={onClear} />
      </Card>
      <Results
        result={result}
        invalidated={invalidated}
        input={input}
        onPage={(page) => {
          update({ page });
        }}
        onOpenItem={onOpenItem}
      />
    </section>
  );
};
