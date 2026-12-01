import { ORPCError } from "@orpc/client";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { ItemDetailError, ItemDetailView } from "@/features/items/public";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/items/$itemId");
const ItemPage = () => {
  const { itemId } = route.useParams();
  return <ItemDetailView key={itemId} itemId={itemId} />;
};

export const Route = createFileRoute("/_owner/items/$itemId")({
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
