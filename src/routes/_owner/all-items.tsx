import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { allItemsSearch } from "@/features/library/params";
import { allItemsOptions } from "@/features/library/queries";
import {
  AllItemsError,
  AllItemsLoading,
} from "@/features/library/ui/components/all-items-states";
import { AllItemsView } from "@/features/library/ui/views/all-items-view";
import { pageHead } from "@/lib/page-title";

const route = getRouteApi("/_owner/all-items");

const AllItemsPage = () => {
  const search = route.useSearch();
  return <AllItemsView {...search} />;
};

export const Route = createFileRoute("/_owner/all-items")({
  validateSearch: allItemsSearch,
  loaderDeps: ({ search: { type, order } }) => ({ type, order }),
  // The query stays out of loaderDeps: typing keeps this match and its field
  // mounted, and the view swaps the list when the new results arrive.
  loader: async ({ context, deps, location }) => {
    const { query } = allItemsSearch.parse(location.search);
    await context.queryClient.infiniteQuery(
      allItemsOptions({ ...deps, query })
    );
  },
  pendingComponent: AllItemsLoading,
  errorComponent: AllItemsError,
  head: () => pageHead("All Items"),
  component: AllItemsPage,
});
