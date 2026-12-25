import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { z } from "zod";

import { ItemNotFound } from "@/components/layout/not-found";
import { trashSearch } from "@/features/trash/params";
import { trashedOptions } from "@/features/trash/queries";
import { TrashError, TrashView } from "@/features/trash/ui/views/trash-view";
import { isNotFound } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { pageHead } from "@/lib/page-title";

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
    // Both reads finish first: a page streamed while the list still loads does
    // not hydrate as its "Item not found".
    const reads = await Promise.allSettled([
      context.queryClient.query(
        rpcQuery.items.trashedDetail.queryOptions({
          input: { id: params.itemId },
        })
      ),
      context.queryClient.infiniteQuery(trashedOptions(deps)),
    ]);
    for (const read of reads) {
      if (read.status === "rejected") {
        if (isNotFound(read.reason)) {
          notFound({ throw: true });
        }
        throw read.reason;
      }
    }
  },
  pendingComponent: () => <output>Loading Trashed Item…</output>,
  notFoundComponent: ItemNotFound,
  errorComponent: TrashError,
  head: () => pageHead("Trash"),
  component: ItemPage,
});
