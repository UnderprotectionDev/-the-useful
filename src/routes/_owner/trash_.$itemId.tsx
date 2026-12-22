import { ORPCError } from "@orpc/client";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { trashSearch } from "@/features/trash/params";
import { trashedOptions } from "@/features/trash/queries";
import { TrashError, TrashView } from "@/features/trash/ui/views/trash-view";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/trash_/$itemId");
const ItemPage = () => {
  const { itemId } = route.useParams();
  return <TrashView was={route.useSearch().was} itemId={itemId} />;
};

export const Route = createFileRoute("/_owner/trash_/$itemId")({
  validateSearch: trashSearch,
  loaderDeps: ({ search: { was } }) => ({ was }),
  loader: async ({ params, context, deps }) => {
    if (!z.uuid().safeParse(params.itemId).success) {
      notFound({ throw: true });
    }
    try {
      await Promise.all([
        context.queryClient.infiniteQuery(trashedOptions(deps)),
        context.queryClient.query(
          rpcQuery.items.trashedDetail.queryOptions({
            input: { id: params.itemId },
          })
        ),
      ]);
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
