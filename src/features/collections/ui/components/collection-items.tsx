import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { ChevronRight, FileText, GalleryHorizontal, List } from "lucide-react";
import { useState } from "react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  ItemDescription,
} from "@/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { CollectionView } from "@/features/collections/schemas";
import { collectionView } from "@/features/collections/schemas";
import type { BrowseItemSummary } from "@/features/items/schemas";
import { validityLabels } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const viewLabels = { list: "List", gallery: "Gallery" } as const;
const DeprecatedBadge = ({ entry }: { entry: BrowseItemSummary }) =>
  entry.validity === "deprecated" ? (
    <Badge variant="secondary">{validityLabels.deprecated}</Badge>
  ) : null;

const GalleryPreview = ({ entry }: { entry: BrowseItemSummary }) => {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex h-32 items-center justify-center overflow-hidden bg-muted/40">
      {entry.previewAssetId !== null && !failed ? (
        <img
          alt={`Preview of ${entry.title}`}
          className="size-full object-contain"
          loading="lazy"
          src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
          onError={() => {
            setFailed(true);
          }}
        />
      ) : (
        <FileText aria-hidden="true" className="size-8 text-muted-foreground" />
      )}
    </div>
  );
};

const GalleryItems = ({ items }: { items: BrowseItemSummary[] }) => (
  <ul
    aria-label="Collection Items"
    className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
  >
    {items.map((entry) => (
      <li key={entry.id} className="min-w-0">
        <Card className="group relative h-full gap-0 py-0 focus-within:bg-highlight hover:bg-highlight">
          <GalleryPreview key={entry.previewAssetId} entry={entry} />
          <CardContent className="space-y-2 p-3">
            <Link
              className={`${itemRowLinkClassName} block font-semibold`}
              params={{ itemId: entry.id }}
              to="/items/$itemId"
            >
              {entry.title}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              {entry.itemType !== null && (
                <span className="text-label text-muted-foreground">
                  {entry.itemType}
                </span>
              )}
              <DeprecatedBadge entry={entry} />
            </div>
          </CardContent>
        </Card>
      </li>
    ))}
  </ul>
);

const ListItems = ({ items }: { items: BrowseItemSummary[] }) => (
  <Card className="py-0">
    <ul className="divide-y" aria-label="Collection Items">
      {items.map((entry) => (
        <Item
          key={entry.id}
          render={<li />}
          className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight"
        >
          <ItemMedia variant="icon" className={itemRowIconClassName}>
            <FileText aria-hidden="true" />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="line-clamp-none flex w-full min-w-0 flex-wrap gap-2">
              <Link
                className={itemRowLinkClassName}
                params={{ itemId: entry.id }}
                to="/items/$itemId"
              >
                {entry.title}
              </Link>
              {entry.itemType !== null && (
                <span className="text-label text-muted-foreground">
                  {entry.itemType}
                </span>
              )}
              <DeprecatedBadge entry={entry} />
            </ItemTitle>
            {entry.description !== null && entry.description !== "" && (
              <ItemDescription className="wrap-break-word">
                {entry.description}
              </ItemDescription>
            )}
          </ItemContent>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
          />
        </Item>
      ))}
    </ul>
  </Card>
);

const BrowseResults = ({
  items,
  view,
  page,
}: {
  items: BrowseItemSummary[];
  view: CollectionView;
  page: number;
}) => {
  if (items.length > 0) {
    return view === "gallery" ? (
      <GalleryItems items={items} />
    ) : (
      <ListItems items={items} />
    );
  }
  if (page > 0) {
    return <p>No Items on this page.</p>;
  }
  return (
    <Empty className="border bg-card py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 text-muted-foreground">
          <FileText aria-hidden="true" className="size-6" />
        </EmptyMedia>
        <EmptyTitle>No Items yet</EmptyTitle>
        <EmptyDescription>
          Use New Item, paste content, or drop a file here to start this
          Collection.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const BrowsePageContent = ({
  query,
  view,
  page,
  hydrated,
}: {
  query: UseQueryResult<{ items: BrowseItemSummary[] }>;
  view: CollectionView | undefined;
  page: number;
  hydrated: boolean;
}) => {
  if (query.isPending || (query.isError && !hydrated)) {
    return <output>Loading Items…</output>;
  }
  if (query.isError) {
    return (
      <Card>
        <CardContent>
          <RetryAlert
            message="Unable to load Items."
            pending={query.isFetching}
            onRetry={() => {
              void query.refetch();
            }}
          />
        </CardContent>
      </Card>
    );
  }
  return view === undefined ? null : (
    <BrowseResults items={query.data.items} view={view} page={page} />
  );
};

const DefaultViewControl = ({
  view,
  defaultView,
  disabled,
  onSave,
}: {
  view: CollectionView;
  defaultView: CollectionView;
  disabled: boolean;
  onSave: () => void;
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="text-sm text-muted-foreground" aria-live="polite">
      Default view: {viewLabels[defaultView]}
    </span>
    <Button
      size="sm"
      variant="outline"
      disabled={disabled || view === defaultView}
      onClick={onSave}
    >
      Set as default
    </Button>
  </div>
);

const BrowsePagination = ({
  page,
  hasNext,
  pending,
  hydrated,
  onPageChange,
}: {
  page: number;
  hasNext: boolean;
  pending: boolean;
  hydrated: boolean;
  onPageChange: (page: number) => void;
}) => {
  if (!hasNext && page === 0) {
    return null;
  }
  return (
    <nav
      aria-label="Item pages"
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <Button
        variant="outline"
        disabled={!hydrated || pending || page === 0}
        onClick={() => {
          onPageChange(page - 1);
        }}
      >
        Previous page
      </Button>
      <span className="text-sm text-muted-foreground" aria-live="polite">
        Page {page + 1}
      </span>
      <Button
        variant="outline"
        disabled={!hydrated || !hasNext}
        onClick={() => {
          onPageChange(page + 1);
        }}
      >
        Next page
      </Button>
    </nav>
  );
};

export const CollectionItems = ({ collectionId }: { collectionId: string }) => {
  const hydrated = useHydrated();
  const client = useQueryClient();
  const [viewOverride, setViewOverride] = useState<CollectionView | null>(null);
  const [page, setPage] = useState(0);
  const query = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: collectionId, page },
    })
  );
  const { data, isError, isPending } = query;
  const view = viewOverride ?? data?.defaultView;
  const saveDefault = useMutation(
    rpcQuery.collections.setDefaultView.mutationOptions({
      onSuccess: async ({ id, defaultView }) => {
        const filters = {
          queryKey: rpcQuery.collections.listItems.key({ input: { id } }),
        };
        // Acknowledged preference applies to all cached pages of this Collection.
        await client.cancelQueries(filters);
        client.setQueriesData<NonNullable<typeof data>>(
          filters,
          (cached) => cached && { ...cached, defaultView }
        );
        await client.invalidateQueries(filters);
      },
    })
  );
  return (
    <section aria-label="Items" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-title font-semibold">Items</h2>
        <ToggleGroup
          aria-label="Collection view"
          disabled={!hydrated || !data}
          value={view === undefined ? [] : [view]}
          onValueChange={(values) => {
            const next = collectionView.safeParse(values[0]);
            if (next.success) {
              setViewOverride(next.data);
            }
          }}
          variant="outline"
          spacing={0}
        >
          <ToggleGroupItem value="gallery">
            <GalleryHorizontal aria-hidden="true" />
            Gallery
          </ToggleGroupItem>
          <ToggleGroupItem value="list">
            <List aria-hidden="true" />
            List
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {data && view !== undefined && (
        <DefaultViewControl
          view={view}
          defaultView={data.defaultView}
          disabled={!hydrated || saveDefault.isPending || isError}
          onSave={() => {
            saveDefault.mutate({ id: collectionId, defaultView: view });
          }}
        />
      )}
      {saveDefault.isError && (
        <p role="alert" className="text-sm text-destructive">
          Unable to save default view. Try again.
        </p>
      )}
      <BrowsePageContent
        query={query}
        view={view}
        page={page}
        hydrated={hydrated}
      />
      <BrowsePagination
        page={page}
        hasNext={!isError && data?.hasNext === true}
        pending={isPending}
        hydrated={hydrated}
        onPageChange={setPage}
      />
    </section>
  );
};
