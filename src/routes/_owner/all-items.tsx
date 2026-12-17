import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { allItemsSearch } from "@/features/library/params";
import { allItemsOptions } from "@/features/library/queries";
import {
  AllItemsError,
  AllItemsLoading,
} from "@/features/library/ui/components/all-items-states";
import { AllItemsView } from "@/features/library/ui/views/all-items-view";

const route = getRouteApi("/_owner/all-items");

const AllItemsPage = () => {
  const search = route.useSearch();
  return <AllItemsView {...search} />;
};

export const Route = createFileRoute("/_owner/all-items")({
  validateSearch: allItemsSearch,
  loaderDeps: ({ search: { type, order } }) => ({ type, order }),
  loader: async ({ context, deps }) => {
    await context.queryClient.infiniteQuery(allItemsOptions(deps));
  },
  pendingComponent: AllItemsLoading,
  errorComponent: AllItemsError,
  component: AllItemsPage,
});
