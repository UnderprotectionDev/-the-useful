import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Archive, FileText } from "lucide-react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import { LoadMore } from "@/components/layout/load-more";
import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { keepPageFocus } from "@/components/layout/route-focus";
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
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { archivedOptions } from "@/features/items/queries";
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";

const savedDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export const ArchiveView = () => {
  const query = useSuspenseInfiniteQuery(archivedOptions());
  const { data, isRefetchError, isFetching } = query;
  const items = data.pages.flatMap((page) => page.items);
  const total = data.pages[0]?.total ?? 0;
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
                {total}
              </span>
              {total === 1 ? "Item" : "Items"}
            </Badge>
          )
        }
      />
      {isRefetchError && (
        <RetryAlert
          message="Unable to refresh Archive."
          pending={isFetching}
          onRetry={() => {
            void query.refetch();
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
                <ItemMedia variant="icon" className={itemRowIconClassName}>
                  <FileText aria-hidden="true" />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="line-clamp-none flex w-full min-w-0 flex-wrap gap-2">
                    <Link
                      to="/items/$itemId"
                      params={{ itemId: entry.id }}
                      className={itemRowLinkClassName}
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
                <time
                  dateTime={entry.createdAt}
                  title={savedDate.format(new Date(entry.createdAt))}
                  className="shrink-0 font-mono text-body-sm text-subtle-foreground max-sm:hidden"
                >
                  Saved {savedDate.format(new Date(entry.createdAt))}
                </time>
                <ItemActions className="relative z-10">
                  <UnarchiveItemButton
                    compact
                    id={entry.id}
                    label={`Unarchive ${entry.title}`}
                    refreshing={isFetching}
                    onUnarchived={() => {
                      toast.add({
                        title: "Item unarchived",
                        description: entry.title,
                        type: "success",
                      });
                      keepPageFocus();
                    }}
                  />
                </ItemActions>
              </Item>
            ))}
          </ul>
        </Card>
      )}
      {!isRefetchError && (
        <LoadMore shown={items.length} total={total} query={query} />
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
