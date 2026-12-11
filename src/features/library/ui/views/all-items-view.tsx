import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { FileText, List } from "lucide-react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { validityLabels } from "@/features/items/schemas";
import type { AllItemSummary } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const AllItemsHeading = () => (
  <PageHeader
    icon={List}
    title="All Items"
    description="Explore Active Items across your Library."
  />
);

const ItemList = ({ items }: { items: AllItemSummary[] }) => (
  <Card className="py-0">
    <ul aria-label="All Items" className="divide-y">
      {items.map((entry) => (
        <Item
          key={entry.id}
          render={<li />}
          className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight"
        >
          <ItemMedia variant="icon" className={itemRowIconClassName}>
            {entry.previewAssetId === null ? (
              <FileText aria-hidden="true" />
            ) : (
              <img
                alt=""
                loading="lazy"
                className="size-full rounded-md object-cover"
                src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
              />
            )}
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
              {entry.validity === "deprecated" && (
                <Badge variant="secondary">{validityLabels.deprecated}</Badge>
              )}
            </ItemTitle>
            {entry.description !== null && entry.description !== "" && (
              <ItemDescription className="wrap-break-word">
                {entry.description}
              </ItemDescription>
            )}
            <p className="text-xs wrap-break-word text-muted-foreground">
              {entry.memberships.map(({ path }) => path).join(" · ") || "Inbox"}
            </p>
          </ItemContent>
        </Item>
      ))}
    </ul>
  </Card>
);

const Pagination = ({ page, hasNext }: { page: number; hasNext: boolean }) =>
  (page > 0 || hasNext) && (
    <nav
      aria-label="All Items pagination"
      className="flex items-center justify-between gap-3"
    >
      {page > 0 ? (
        <Link
          to="/all-items"
          search={{ page: page - 1 }}
          className={buttonVariants({ variant: "outline" })}
        >
          Previous page
        </Link>
      ) : (
        <Button variant="outline" disabled>
          Previous page
        </Button>
      )}
      <output className="text-sm text-muted-foreground">Page {page + 1}</output>
      {hasNext ? (
        <Link
          to="/all-items"
          search={{ page: page + 1 }}
          className={buttonVariants({ variant: "outline" })}
        >
          Next page
        </Link>
      ) : (
        <Button variant="outline" disabled>
          Next page
        </Button>
      )}
    </nav>
  );

export const AllItemsView = ({ page }: { page: number }) => {
  const { data, isRefetchError, isFetching, refetch } = useSuspenseQuery(
    rpcQuery.items.allItems.queryOptions({ input: { page } })
  );
  return (
    <section className="space-y-6">
      <AllItemsHeading />
      {isRefetchError ? (
        <RetryAlert
          message="Unable to refresh Items."
          pending={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : (
        <>
          {data.items.length > 0 ? (
            <ItemList items={data.items} />
          ) : (
            <Empty className="border bg-card py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <List aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>
                  {page > 0 ? "No Items on this page" : "No Items yet"}
                </EmptyTitle>
                <EmptyDescription>
                  Use New Item, paste content, or drop a file to capture.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          <Pagination page={page} hasNext={data.hasNext} />
        </>
      )}
    </section>
  );
};

export const AllItemsError = () => {
  const router = useRouter();
  return (
    <section className="space-y-6">
      <AllItemsHeading />
      <RetryAlert
        message="Unable to load Items."
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </section>
  );
};
