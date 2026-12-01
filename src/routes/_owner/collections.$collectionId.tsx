import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { collectionParams } from "@/features/collections/params";
import { CollectionsView } from "@/features/collections/public";
import { rpcQuery } from "@/lib/orpc/query";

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
  loader: async ({ context, params }) => {
    const collections = await context.queryClient.query(
      rpcQuery.collections.list.queryOptions()
    );
    if (collections.some(({ id }) => id === params.collectionId)) {
      await context.queryClient.query(
        rpcQuery.collections.listItems.queryOptions({
          input: { id: params.collectionId },
        })
      );
    }
  },
  component: CollectionPage,
});
