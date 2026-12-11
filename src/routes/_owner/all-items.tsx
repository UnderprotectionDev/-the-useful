import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { itemPageInput } from "@/features/items/schemas";
import {
  AllItemsError,
  AllItemsView,
} from "@/features/library/ui/views/all-items-view";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/all-items");

const AllItemsPage = () => {
  const { page } = route.useSearch();
  return <AllItemsView page={page} />;
};

export const Route = createFileRoute("/_owner/all-items")({
  validateSearch: itemPageInput,
  loaderDeps: ({ search: { page } }) => ({ page }),
  loader: async ({ context, deps }) => {
    await context.queryClient.query(
      rpcQuery.items.allItems.queryOptions({ input: deps })
    );
  },
  pendingComponent: () => <output>Loading Items…</output>,
  errorComponent: AllItemsError,
  component: AllItemsPage,
});
