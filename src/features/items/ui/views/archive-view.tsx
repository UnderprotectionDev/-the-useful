import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Archive, FileText } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { rpcQuery } from "@/lib/orpc/query";

export const ArchiveView = () => {
  const {
    data: items,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.items.archived.queryOptions());
  return (
    <section className="space-y-6">
      <PageHeader
        icon={Archive}
        title="Archive"
        description="Historical Items kept out of ordinary discovery."
        badge={
          !isRefetchError && (
            <Badge className="gap-1.5">
              <span className="font-mono text-mono-sm text-subtle-foreground">
                {items.length}
              </span>
              {items.length === 1 ? "Item" : "Items"}
            </Badge>
          )
        }
      />
      {isRefetchError && (
        <RetryAlert
          message="Unable to refresh Archive."
          pending={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      )}
      {!isRefetchError && items.length === 0 && (
        <Empty className="min-h-64 border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="text-muted-foreground">
              <Archive aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Archive is empty</EmptyTitle>
            <EmptyDescription>
              Archived Items will appear here with their Content and context
              intact.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {!isRefetchError && items.length > 0 && (
        <Card className="py-0">
          <ul className="divide-y" aria-label="Archived Items">
            {items.map((entry) => (
              <Item
                key={entry.id}
                render={<li />}
                className="group relative min-w-0 flex-nowrap rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight"
              >
                <ItemMedia
                  variant="icon"
                  className="size-10 bg-accent text-foreground"
                >
                  <FileText aria-hidden="true" />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="line-clamp-none flex-wrap gap-2">
                    <Link
                      to="/items/$itemId"
                      params={{ itemId: entry.id }}
                      className="min-w-0 wrap-break-word outline-none group-hover:text-foreground after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset"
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
              </Item>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
};

export const ArchiveError = () => {
  const router = useRouter();
  return (
    <RetryAlert
      message="Unable to load Archive."
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
};
