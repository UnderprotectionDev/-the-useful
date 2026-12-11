import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { List } from "lucide-react";
import type { ReactNode } from "react";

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
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination";
import { ItemSummaryRow } from "@/features/items/public";
import { validityLabels } from "@/features/items/schemas";
import type { AllItemSummary } from "@/features/items/schemas";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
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
        <ItemSummaryRow
          key={entry.id}
          item={entry}
          badges={
            <>
              {entry.itemType !== null && (
                <span className="text-label text-muted-foreground">
                  {entry.itemType}
                </span>
              )}
              {entry.validity === "deprecated" && (
                <Badge variant="secondary">{validityLabels.deprecated}</Badge>
              )}
            </>
          }
        >
          <p className="text-xs wrap-break-word text-muted-foreground">
            {entry.memberships.map(({ path }) => path).join(" · ") || "Inbox"}
          </p>
        </ItemSummaryRow>
      ))}
    </ul>
  </Card>
);

const AllItemsPagination = ({
  page,
  hasNext,
}: {
  page: number;
  hasNext: boolean;
}) =>
  (page > 0 || hasNext) && (
    <Pagination aria-label="All Items pagination">
      <PaginationContent className="w-full justify-between gap-3">
        <PaginationItem>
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
        </PaginationItem>
        <PaginationItem>
          <output className="text-sm text-muted-foreground">
            Page {page + 1}
          </output>
        </PaginationItem>
        <PaginationItem>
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
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );

export const AllItemsView = ({ page }: { page: number }) => {
  const options = rpcQuery.items.allItems.queryOptions({ input: { page } });
  const { data, isRefetchError, isFetching, fetchStatus, refetch } =
    useSuspenseQuery(options);
  const invalidated = useIsInvalidated(options.queryKey);
  let content: ReactNode;
  if (isRefetchError) {
    content = (
      <RetryAlert
        message="Unable to refresh Items."
        pending={isFetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  } else if (invalidated && fetchStatus !== "idle") {
    content = <output>Loading Items…</output>;
  } else {
    content = (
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
        <AllItemsPagination page={page} hasNext={data.hasNext} />
      </>
    );
  }
  return (
    <section className="space-y-6">
      <AllItemsHeading />
      {content}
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
