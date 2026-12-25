import { noop } from "@tanstack/react-query";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import {
  collectionParams,
  collectionSearch,
} from "@/features/collections/params";
import { CollectionsView } from "@/features/collections/ui/views/collections-view";
import { rpcQuery } from "@/lib/orpc/query";
import { pageHead } from "@/lib/page-title";

const route = getRouteApi("/_owner/collections/$collectionId");
const CollectionPage = () => {
  const { collectionId } = route.useParams();
  return <CollectionsView key={collectionId} collectionId={collectionId} />;
};
export const Route = createFileRoute("/_owner/collections/$collectionId")({
  params: {
    parse: (params) => collectionParams.parse(params),
    stringify: (params) => params,
  },
  validateSearch: collectionSearch,
  loader: async ({ context, params }) => {
    // Prefetch the first bounded page before SSR; the view owns its retry state.
    const [, collections] = await Promise.all([
      context.queryClient
        .query(
          rpcQuery.collections.listItems.queryOptions({
            input: { id: params.collectionId, page: 0 },
          })
        )
        .catch(noop),
      context.queryClient.query(rpcQuery.collections.list.queryOptions()),
    ]);
    return {
      name: collections.find(({ id }) => id === params.collectionId)?.name,
    };
  },
  head: ({ loaderData }) =>
    pageHead(loaderData?.name ?? "Collection not found"),
  component: CollectionPage,
});
