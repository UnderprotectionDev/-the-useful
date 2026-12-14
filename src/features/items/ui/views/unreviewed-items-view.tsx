import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ListChecks } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { RetryAlert } from "@/components/layout/retry-alert";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { formatOrigin } from "@/features/items/schemas";
import { ItemSummaryRow } from "@/features/items/ui/components/item-summary-row";
import { MaturityAction } from "@/features/items/ui/components/maturity-control";
import { rpcQuery } from "@/lib/orpc/query";

const title = "Unreviewed agent items";
const ReviewHeading = () => <PageHeader icon={ListChecks} title={title} />;

export const UnreviewedItemsView = () => {
  const {
    data: items,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.review.list.queryOptions({ refetchOnWindowFocus: "always" })
  );
  if (isRefetchError) {
    return (
      <section className="space-y-6">
        <ReviewHeading />
        <RetryAlert
          message="Unable to refresh unreviewed agent items."
          pending={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      </section>
    );
  }
  return (
    <section className="space-y-6">
      <ReviewHeading />
      {items.length === 0 ? (
        <Empty className="border bg-card py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListChecks aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>All reviewed</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <Card className="py-0">
          <ul aria-label={title} className="divide-y">
            {items.map((item) => (
              <ItemSummaryRow
                key={item.id}
                item={item}
                badges={
                  item.itemType !== null && (
                    <span className="text-label text-muted-foreground">
                      {item.itemType}
                    </span>
                  )
                }
                actions={
                  <MaturityAction
                    item={{
                      id: item.id,
                      revision: item.revision,
                      maturity: "raw",
                    }}
                    refreshing={isFetching}
                    variant="default"
                  />
                }
              >
                <div className="flex flex-wrap gap-x-3 text-xs wrap-break-word text-muted-foreground">
                  {item.memberships.length === 0 ? (
                    <span>Inbox</span>
                  ) : (
                    item.memberships.map(({ collectionId, path }) => (
                      <span key={collectionId}>{path}</span>
                    ))
                  )}
                </div>
                <p className="text-xs wrap-break-word text-muted-foreground">
                  {formatOrigin(item.origin)}
                </p>
              </ItemSummaryRow>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
};

export const UnreviewedItemsError = () => {
  const router = useRouter();
  return (
    <section className="space-y-6">
      <ReviewHeading />
      <RetryAlert
        message="Unable to load unreviewed agent items."
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </section>
  );
};
