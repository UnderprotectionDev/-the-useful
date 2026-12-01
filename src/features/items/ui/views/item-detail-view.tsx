import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DetailContent } from "@/features/items/ui/components/content/detail-content";
import { DetailProperties } from "@/features/items/ui/components/detail-properties";
import { rpcQuery } from "@/lib/orpc/query";

export const ItemDetailView = ({ itemId }: { itemId: string }) => {
  const {
    data: detail,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: itemId } })
  );
  if (isRefetchError) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold" role="alert">
          Unable to refresh Item.
        </h1>
        <Button
          variant="outline"
          disabled={isFetching}
          onClick={() => {
            void refetch();
          }}
        >
          Retry
        </Button>
        <Link to="/" className="ml-3 text-sm underline">
          Library
        </Link>
      </div>
    );
  }
  return (
    <article className="space-y-6">
      <header className="space-y-3">
        <Link to="/" className="text-sm underline">
          Library
        </Link>
        <h1 className="text-3xl font-semibold wrap-break-word">
          {detail.title}
        </h1>
        {detail.itemType !== null && (
          <Badge variant="outline">{detail.itemType}</Badge>
        )}
        {detail.description !== null && (
          <p className="wrap-break-word whitespace-pre-wrap text-muted-foreground">
            {detail.description}
          </p>
        )}
      </header>
      <section aria-label="Content" className="space-y-4">
        <h2 className="text-xl font-semibold">Content</h2>
        <DetailContent document={detail.content} />
      </section>
      <DetailProperties detail={detail} refreshing={isFetching} />
    </article>
  );
};

export const ItemDetailError = () => {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Unable to load Item</h1>
      <Button
        onClick={() => {
          void router.invalidate();
        }}
      >
        Retry
      </Button>
      <Link to="/" className="ml-3 text-sm underline">
        Library
      </Link>
    </div>
  );
};
