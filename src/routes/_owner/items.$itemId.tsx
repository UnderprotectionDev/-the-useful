import {
  createFileRoute,
  getRouteApi,
  notFound,
  redirect,
} from "@tanstack/react-router";
import { z } from "zod";

import { ItemNotFound } from "@/components/layout/not-found";
import { itemPageSearch } from "@/features/items/params";
import { ItemDetailError, ItemDetailView } from "@/features/items/public";
import { isNotFound } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { pageHead } from "@/lib/page-title";

const route = getRouteApi("/_owner/items/$itemId");
const ItemPage = () => {
  const { itemId } = route.useParams();
  const { from, fromPage = 0, edit = false, image } = route.useSearch();
  return (
    <ItemDetailView
      key={itemId}
      itemId={itemId}
      startInEdit={edit}
      imageId={image}
      origin={
        from === undefined ? undefined : { collectionId: from, page: fromPage }
      }
    />
  );
};

export const Route = createFileRoute("/_owner/items/$itemId")({
  validateSearch: itemPageSearch,
  loader: async ({ params, context }) => {
    if (!z.uuid().safeParse(params.itemId).success) {
      notFound({ throw: true });
    }
    const input = { id: params.itemId };
    let title: string | undefined;
    try {
      ({ title } = await context.queryClient.query(
        rpcQuery.items.detail.queryOptions({ input })
      ));
    } catch (error) {
      if (!isNotFound(error)) {
        throw error;
      }
      // An old link to a Trashed Item leads to its place in Trash.
      try {
        await context.queryClient.query(
          rpcQuery.items.trashedDetail.queryOptions({ input })
        );
      } catch (trashError) {
        if (isNotFound(trashError)) {
          notFound({ throw: true });
        }
        throw trashError;
      }
      redirect({
        to: "/trash/$itemId",
        params,
        replace: true,
        throw: true,
      });
    }
    return { title };
  },
  head: ({ loaderData }) => pageHead(loaderData?.title),
  pendingComponent: () => <output>Loading Item…</output>,
  notFoundComponent: ItemNotFound,
  errorComponent: ItemDetailError,
  component: ItemPage,
});
