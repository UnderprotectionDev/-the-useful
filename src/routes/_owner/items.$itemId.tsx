import { ORPCError } from "@orpc/client";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { collectionItemOriginSearch } from "@/features/collections/params";
import { ItemDetailError, ItemDetailView } from "@/features/items/public";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/items/$itemId");
const ItemPage = () => {
  const { itemId } = route.useParams();
  const { from, fromPage = 0 } = route.useSearch();
  return (
    <ItemDetailView
      key={itemId}
      itemId={itemId}
      origin={
        from === undefined ? undefined : { collectionId: from, page: fromPage }
      }
    />
  );
};

export const Route = createFileRoute("/_owner/items/$itemId")({
  validateSearch: collectionItemOriginSearch,
  loader: async ({ params, context }) => {
    if (!z.uuid().safeParse(params.itemId).success) {
      notFound({ throw: true });
    }
    try {
      await context.queryClient.query(
        rpcQuery.items.detail.queryOptions({ input: { id: params.itemId } })
      );
    } catch (error) {
      if (error instanceof ORPCError && error.code === "NOT_FOUND") {
        notFound({ throw: true });
      }
      throw error;
    }
  },
  pendingComponent: () => <output>Loading Item…</output>,
  errorComponent: ItemDetailError,
  component: ItemPage,
});
