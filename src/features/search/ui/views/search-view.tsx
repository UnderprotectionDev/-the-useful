import { noop, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { getRouteApi, useHydrated } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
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
import { hasSearchCriteria } from "@/features/search/schemas";
import type { SearchInput, SearchResult } from "@/features/search/schemas";
import { SearchFilters } from "@/features/search/ui/components/search-filters";
import {
  CollectionResults,
  ItemResults,
} from "@/features/search/ui/components/search-results";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/search");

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
  input,
  onPage,
}: {
  result: UseQueryResult<SearchResult>;
  input: SearchInput;
  onPage: (page: number) => void;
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
  if (result.isPending) {
    return <output>Searching…</output>;
  }
  const { collections, items, hasNext } = result.data;
  return (
    <div className="space-y-5">
      {collections.length > 0 && <CollectionResults entries={collections} />}
      {items.length > 0 && <ItemResults entries={items} />}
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

export const SearchView = () => {
  const input = route.useSearch();
  const navigate = route.useNavigate();
  const hydrated = useHydrated();
  const [draft, setDraft] = useState<{ query: string; value: string } | null>(
    null
  );
  const queryText = draft?.query === input.query ? draft.value : input.query;
  const result = useQuery({
    ...rpcQuery.search.query.queryOptions({ input }),
    enabled: hasSearchCriteria(input),
    retry: false,
    staleTime: 0,
  });
  const update = (patch: Partial<SearchInput>) => {
    navigate({
      search: (previous) => ({ ...previous, page: 0, ...patch }),
    }).catch(noop);
  };
  return (
    <section className="space-y-6">
      <PageHeader
        icon={Search}
        title="Search"
        description="Find stored Items and Collections in your Library."
      />
      <Card className="gap-4 p-4">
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
        <SearchFilters
          input={input}
          update={update}
          onClear={() => {
            navigate({ search: { query: input.query } }).catch(noop);
          }}
        />
      </Card>
      <Results
        result={result}
        input={input}
        onPage={(page) => {
          update({ page });
        }}
      />
    </section>
  );
};
