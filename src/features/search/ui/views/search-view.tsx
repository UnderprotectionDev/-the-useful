import { noop, useQuery } from "@tanstack/react-query";
import {
  History,
  Layers,
  LoaderCircle,
  RefreshCw,
  Search,
  SearchX,
  XCircle,
} from "lucide-react";

import { RetryAlert } from "@/components/layout/retry-alert";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { collectionPath } from "@/features/collections/public";
import { itemTypes } from "@/features/items/schemas";
import { searchQueryOptions } from "@/features/search/query-options";
import {
  hasItemValueFilters,
  hasSearchCriteria,
  searchResultType,
} from "@/features/search/schemas";
import type { SearchResult, WebSearchInput } from "@/features/search/schemas";
import { SearchPath } from "@/features/search/ui/components/search-collection-tree";
import {
  SearchFilters,
  SearchHistory,
  SearchScope,
} from "@/features/search/ui/components/search-filters";
import { SearchQuery } from "@/features/search/ui/components/search-query";
import {
  SearchResults,
  SearchSkeleton,
} from "@/features/search/ui/components/search-results";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

type Update = (patch: Partial<WebSearchInput>) => void;
const number = new Intl.NumberFormat("en");
const countLabel = (count: number, label: string) =>
  `${number.format(count)} ${label}${count === 1 ? "" : "s"}`;

const ResultsTabs = ({
  input,
  data,
  update,
}: {
  input: WebSearchInput;
  data?: SearchResult;
  update: Update;
}) => {
  const facets = data?.facets;
  const types = [
    {
      type: "all",
      label: "All",
      count: facets && facets.items + facets.collections,
    },
    ...itemTypes.map((type) => ({
      type,
      label: type,
      count: facets && (facets.types[type] ?? 0),
    })),
    { type: "collections", label: "Collections", count: facets?.collections },
  ];
  return (
    <fieldset
      aria-label="Result type"
      className="flex min-w-0 items-center gap-1.5 pt-3 max-md:-mx-1 max-md:scrollbar-none max-md:overflow-x-auto max-md:px-1 max-md:pb-1 md:flex-wrap"
    >
      {types.map(({ type, label, count }) => {
        const selected = type === (input.resultType ?? "all");
        return (
          <Button
            key={type}
            variant="ghost"
            size="sm"
            aria-pressed={selected}
            disabled={count === 0 && !selected}
            className={cn(
              "gap-2 px-2.5 font-normal text-muted-foreground aria-pressed:bg-selection aria-pressed:font-semibold aria-pressed:text-foreground",
              type === "collections" && "ml-1"
            )}
            onClick={() => {
              update({
                resultType:
                  type === "all" ? undefined : searchResultType.parse(type),
              });
            }}
          >
            {label}
            {count !== undefined && (
              <span className="font-normal text-muted-foreground">
                {number.format(count)}
              </span>
            )}
          </Button>
        );
      })}
    </fieldset>
  );
};

const countSummary = (input: WebSearchInput, data: SearchResult) => {
  const { facets } = data;
  const items = facets?.items ?? data.items.length;
  const collections = facets?.collections ?? data.collections.length;
  if (input.resultType === "collections") {
    return countLabel(collections, "Collection");
  }
  if (input.resultType !== undefined) {
    return countLabel(
      facets?.types[input.resultType] ?? data.items.length,
      "Item"
    );
  }
  const history = facets?.history ?? 0;
  if (items + collections === 0) {
    return "0 results";
  }
  if (collections === 0) {
    return `${countLabel(items, "Item")}${history ? ` · ${history} included by history` : ""}`;
  }
  return `${countLabel(items + collections, "result")} · ${countLabel(items, "Item")} · ${countLabel(collections, "Collection")}`;
};

const Searching = ({ path, query }: { path?: string; query: string }) => (
  <>
    <LoaderCircle
      aria-hidden="true"
      className="mr-2 inline size-3.5 motion-safe:animate-spin"
    />
    Searching {path ?? "Library"}
    {query && ` for “${query}”`}
  </>
);

const ItemFilterNotice = ({ input }: { input: WebSearchInput }) => {
  if (!hasItemValueFilters(input)) {
    return null;
  }
  const hasTypeFilter =
    input.itemType !== undefined || (input.itemTypes?.length ?? 0) > 0;
  return (
    <span className="block">
      {hasTypeFilter
        ? "Item type filters hide Collection results."
        : "Item filters hide Collection results."}
    </span>
  );
};

const ResultSummary = ({
  input,
  path,
  data,
  loading,
  empty,
  update,
}: {
  input: WebSearchInput;
  path?: string;
  data?: SearchResult;
  loading: boolean;
  empty: boolean;
  update: Update;
}) => (
  <>
    {!empty && <ResultsTabs input={input} data={data} update={update} />}
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-6 gap-y-1 border-b border-divider pb-3 text-body-sm leading-label text-muted-foreground",
        empty ? "pt-4" : "pt-2"
      )}
    >
      <output aria-live="polite" className="min-w-0 wrap-anywhere">
        {loading && <Searching path={path} query={input.query} />}
        {data && countSummary(input, data)}
        {data && !empty && <ItemFilterNotice input={input} />}
      </output>
      {!empty &&
        input.resultType !== "collections" &&
        !input.includeArchived &&
        !input.includeDeprecated && (
          <span>
            <History aria-hidden="true" className="mr-2 inline size-3.5" />
            Archived and Deprecated Items are excluded
          </span>
        )}
    </div>
  </>
);

const SearchEmpty = ({
  initial,
  input,
  path,
  suggestion,
  update,
}: {
  initial: boolean;
  input: WebSearchInput;
  path?: string;
  suggestion?: string;
  update: Update;
}) => {
  let title = "No results";
  if (initial) {
    title = "Search your Library";
  } else if (input.query) {
    title = `No results for “${input.query}”`;
  }
  return (
    <Empty className="mx-auto max-w-140 gap-4 border-0 px-3 pt-16 pb-24 text-center md:pt-30">
      <EmptyHeader className="max-w-full gap-2.5">
        <EmptyMedia className="mb-1 text-muted-foreground [&_svg]:size-4">
          {initial ? (
            <Search aria-hidden="true" />
          ) : (
            <SearchX aria-hidden="true" />
          )}
        </EmptyMedia>
        <EmptyTitle className="text-title font-semibold wrap-anywhere">
          {title}
        </EmptyTitle>
        <EmptyDescription className="text-body wrap-anywhere">
          {initial &&
            "Enter a query or choose Item filters to find relevant results."}
          {!initial &&
            (path === undefined ? (
              "Try a different query or clear filters to broaden your search."
            ) : (
              <>
                You’re searching {input.directOnly ? "direct members of" : "in"}{" "}
                <SearchPath path={`${path}.`} />{" "}
                {input.directOnly
                  ? "Include subcollections or search the whole Library."
                  : "Try another query or search the whole Library."}
              </>
            ))}
        </EmptyDescription>
        {suggestion !== undefined && (
          <Button
            variant="link"
            className="self-center"
            onClick={() => {
              update({ query: suggestion });
            }}
          >
            Did you mean “{suggestion}”?
          </Button>
        )}
      </EmptyHeader>
      {!initial && (
        <EmptyContent className="max-w-full gap-1">
          <div className="flex flex-wrap justify-center gap-2">
            {input.directOnly && input.collectionId !== undefined && (
              <Button
                onClick={() => {
                  update({ directOnly: false });
                }}
              >
                Include subcollections
              </Button>
            )}
            {input.collectionId !== undefined && (
              <Button
                variant="outline"
                className="inset-ring-border"
                onClick={() => {
                  update({
                    directOnly: false,
                    collectionId: undefined,
                    collectionFilter: undefined,
                  });
                }}
              >
                <Layers aria-hidden="true" className="size-3.5" /> Search
                Library
              </Button>
            )}
          </div>
          {(!input.includeArchived || !input.includeDeprecated) && (
            <Button
              variant="ghost"
              className="font-normal text-muted-foreground"
              onClick={() => {
                update({ includeArchived: true, includeDeprecated: true });
              }}
            >
              <History aria-hidden="true" className="size-3.5" /> Include
              archived and deprecated
            </Button>
          )}
        </EmptyContent>
      )}
    </Empty>
  );
};

const useSearchResults = (input: WebSearchInput) => {
  const options = searchQueryOptions({ ...input, presentation: true });
  const hasCriteria = hasSearchCriteria(input);
  const result = useQuery({ ...options, enabled: hasCriteria });
  const invalidated = useIsInvalidated(options.queryKey);
  const loading =
    hasCriteria &&
    (result.isPending || (invalidated && result.fetchStatus !== "idle"));
  const data =
    hasCriteria && !loading && !result.isError ? result.data : undefined;
  const empty = Boolean(
    data &&
    data.items.length + data.collections.length === 0 &&
    input.page === 0 &&
    input.resultType === undefined
  );
  return { result, hasCriteria, loading, data, empty };
};

export const SearchView = ({
  input,
  update,
  onClear,
}: {
  input: WebSearchInput;
  update: Update;
  onClear: () => void;
}) => {
  const { result, hasCriteria, loading, data, empty } = useSearchResults(input);
  const collections = useQuery(rpcQuery.collections.list.queryOptions());
  const origins = useQuery(rpcQuery.search.origins.queryOptions());
  const entries = collections.data ?? [];
  const current = entries.find(({ id }) => id === input.collectionId);
  const path = current && collectionPath(entries, current);

  return (
    <section aria-labelledby="search-title">
      <h1 id="search-title" tabIndex={-1} className="pb-4 text-h2 font-bold">
        Search
      </h1>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,5.44fr)_minmax(0,4.4fr)_minmax(0,3fr)] md:gap-3 [&>:first-child]:max-md:col-span-2">
        <SearchQuery
          input={input}
          path={path}
          collections={entries}
          update={update}
        />
        <SearchScope
          input={input}
          path={path}
          collections={entries}
          update={update}
        />
        <SearchHistory input={input} update={update} />
      </div>
      <SearchFilters
        input={input}
        update={update}
        onClear={onClear}
        collections={entries}
        origins={origins.data ?? []}
        path={path}
        facets={data?.facets}
      />
      {collections.isError && (
        <RetryAlert
          message="Unable to load Collections."
          onRetry={() => {
            collections.refetch().catch(noop);
          }}
        />
      )}
      {origins.isError && (
        <RetryAlert
          message="Unable to load Origins."
          onRetry={() => {
            origins.refetch().catch(noop);
          }}
        />
      )}
      {hasCriteria && (
        <ResultSummary
          input={input}
          path={path}
          data={data}
          loading={loading}
          empty={empty}
          update={update}
        />
      )}
      {!hasCriteria || empty ? (
        <SearchEmpty
          initial={!hasCriteria}
          input={input}
          path={path}
          suggestion={data?.suggestion}
          update={update}
        />
      ) : (
        <div className="pt-6 pb-12">
          <ResultBody
            loading={loading}
            data={data}
            error={result.isError}
            input={input}
            path={path}
            update={update}
            retry={() => {
              result.refetch().catch(noop);
            }}
          />
        </div>
      )}
    </section>
  );
};

const ResultBody = ({
  loading,
  data,
  error,
  input,
  path,
  update,
  retry,
}: {
  loading: boolean;
  data?: SearchResult;
  error: boolean;
  input: WebSearchInput;
  path?: string;
  update: Update;
  retry: () => void;
}) => {
  if (loading) {
    return <SearchSkeleton />;
  }
  if (error) {
    return (
      <Alert
        variant="destructive"
        className="max-w-190 border-border bg-card py-3"
      >
        <XCircle aria-hidden="true" className="size-3.5" />
        <AlertTitle>Search couldn’t finish</AlertTitle>
        <AlertDescription className="text-body-sm">
          The Library didn’t respond, so no results are shown. Your query, scope
          and filters are kept.
        </AlertDescription>
        <AlertAction>
          <Button variant="ghost" size="sm" onClick={retry}>
            <RefreshCw aria-hidden="true" className="size-3.5" /> Retry
          </Button>
        </AlertAction>
      </Alert>
    );
  }
  if (data === undefined) {
    return null;
  }
  return (
    <>
      {data.items.length + data.collections.length > 0 ? (
        <SearchResults data={data} input={input} />
      ) : (
        <SearchEmpty
          initial={false}
          input={input}
          path={path}
          suggestion={data.suggestion}
          update={update}
        />
      )}
      {(input.page > 0 || data.hasNext) && (
        <nav
          aria-label="Search pagination"
          className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4"
        >
          <Button
            variant="outline"
            disabled={input.page === 0}
            onClick={() => {
              update({ page: input.page - 1 });
            }}
          >
            Previous
          </Button>
          <output className="text-body-sm text-muted-foreground">
            Page {input.page + 1}
          </output>
          <Button
            variant="outline"
            disabled={!data.hasNext}
            onClick={() => {
              update({ page: input.page + 1 });
            }}
          >
            Next
          </Button>
        </nav>
      )}
    </>
  );
};
