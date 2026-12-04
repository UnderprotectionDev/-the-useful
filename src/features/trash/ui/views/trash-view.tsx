import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Trash2, FileText } from "lucide-react";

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
import { previousLifecycleLabels } from "@/features/items/schemas";
import { PendingDeletionCleanup } from "@/features/trash/ui/components/pending-deletion-cleanup";
import { rpcQuery } from "@/lib/orpc/query";

export const TrashView = () => {
  const {
    data: items,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.items.trashed.queryOptions());
  return (
    <section className="space-y-6">
      <PageHeader
        icon={Trash2}
        title="Trash"
        description="Items kept here until restored or permanently deleted."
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
          message="Unable to refresh Trash."
          pending={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      )}
      <PendingDeletionCleanup />
      {!isRefetchError && items.length === 0 && (
        <Empty className="min-h-64 border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="text-muted-foreground">
              <Trash2 aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Trash is empty</EmptyTitle>
            <EmptyDescription>
              Trashed Items will appear here with their Content and context
              intact.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {!isRefetchError && items.length > 0 && (
        <Card className="py-0">
          <ul className="divide-y" aria-label="Trashed Items">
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
                      to="/trash/$itemId"
                      params={{ itemId: entry.id }}
                      className="min-w-0 wrap-break-word outline-none group-hover:text-foreground after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset"
                    >
                      {entry.title}
                    </Link>
                    <Badge>
                      Previously{" "}
                      {previousLifecycleLabels[entry.previousLifecycle]}
                    </Badge>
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

export const TrashError = () => {
  const router = useRouter();
  return (
    <RetryAlert
      message="Unable to load Trash."
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
};
