import { ORPCError } from "@orpc/client";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { TrashError } from "@/features/trash/ui/views/trash-view";
import { TrashedItemView } from "@/features/trash/ui/views/trashed-item-view";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/trash_/$itemId");
const ItemPage = () => {
  const { itemId } = route.useParams();
  return <TrashedItemView key={itemId} itemId={itemId} />;
};

export const Route = createFileRoute("/_owner/trash_/$itemId")({
  loader: async ({ params, context }) => {
    if (!z.uuid().safeParse(params.itemId).success) {
      notFound({ throw: true });
    }
    try {
      await context.queryClient.query(
        rpcQuery.items.trashedDetail.queryOptions({
          input: { id: params.itemId },
        })
      );
    } catch (error) {
      if (error instanceof ORPCError && error.code === "NOT_FOUND") {
        notFound({ throw: true });
      }
      throw error;
    }
  },
  pendingComponent: () => <output>Loading Trashed Item…</output>,
  errorComponent: TrashError,
  component: ItemPage,
});
