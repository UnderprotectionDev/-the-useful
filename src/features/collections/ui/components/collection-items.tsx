import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, FileText } from "lucide-react";

import { RetryAlert } from "@/components/layout/retry-alert";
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
import { rpcQuery } from "@/lib/orpc/query";

export const CollectionItems = ({ collectionId }: { collectionId: string }) => {
  const {
    data: items,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.collections.listItems.queryOptions({ input: { id: collectionId } })
  );
  return (
    <section aria-label="Items" className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="text-title font-semibold">Items</h2>
        {!isRefetchError && (
          <span className="font-mono text-mono-sm text-subtle-foreground">
            {items.length}
          </span>
        )}
      </div>
      {isRefetchError ? (
        <Card>
          <CardContent>
            <RetryAlert
              message="Unable to load Items."
              pending={isFetching}
              onRetry={() => {
                void refetch();
              }}
            />
          </CardContent>
        </Card>
      ) : null}
      {!isRefetchError && items.length === 0 && (
        <Empty className="border bg-card py-8">
          <EmptyHeader>
            <EmptyMedia
              variant="icon"
              className="size-12 text-muted-foreground"
            >
              <FileText aria-hidden="true" className="size-6" />
            </EmptyMedia>
            <EmptyTitle>No Items yet</EmptyTitle>
            <EmptyDescription>
              Use New Item, paste content, or drop a file here to start this
              Collection.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {!isRefetchError && items.length > 0 && (
        <Card className="py-0">
          <ul className="divide-y" aria-label="Collection Items">
            {items.map((entry) => (
              <Item
                key={entry.id}
                render={<li />}
                className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight"
              >
                <ItemMedia
                  variant="icon"
                  className="size-10 shrink-0 rounded-lg bg-accent text-foreground"
                >
                  <FileText aria-hidden="true" />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="line-clamp-none flex-wrap gap-2">
                    <Link
                      className="min-w-0 wrap-break-word outline-none group-hover:text-foreground after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset"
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
      )}
    </section>
  );
};
