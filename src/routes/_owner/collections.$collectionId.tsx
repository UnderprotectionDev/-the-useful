import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { CollectionsView } from "@/features/collections/public";
import { collectionId } from "@/features/collections/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/collections/$collectionId");
const CollectionPage = () => (
  <CollectionsView
    key={route.useParams().collectionId}
    collectionId={route.useParams().collectionId}
  />
);
export const Route = createFileRoute("/_owner/collections/$collectionId")({
  params: {
    parse: (params) => ({
      collectionId: collectionId.parse(params.collectionId),
    }),
    stringify: (params) => params,
  },
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.collections.list.queryOptions());
  },
  component: CollectionPage,
});
