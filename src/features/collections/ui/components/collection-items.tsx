import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
      <h2 className="text-xl font-semibold">Items</h2>
      {isRefetchError ? (
        <div className="space-y-2">
          <p role="alert">Unable to load Items.</p>
          <Button
            variant="outline"
            disabled={isFetching}
            onClick={() => {
              void refetch();
            }}
          >
            Retry
          </Button>
        </div>
      ) : null}
      {!isRefetchError && items.length === 0 && (
        <p className="text-muted-foreground">No Items yet.</p>
      )}
      {!isRefetchError && items.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {items.map((entry) => (
            <li key={entry.id} className="space-y-1 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  className="font-medium wrap-break-word underline-offset-4 hover:underline"
                  params={{ itemId: entry.id }}
                  to="/items/$itemId"
                >
                  {entry.title}
                </Link>
                {entry.itemType !== null && (
                  <Badge variant="secondary">{entry.itemType}</Badge>
                )}
              </div>
              {entry.description !== null && entry.description !== "" && (
                <p className="text-sm wrap-break-word text-muted-foreground">
                  {entry.description}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
