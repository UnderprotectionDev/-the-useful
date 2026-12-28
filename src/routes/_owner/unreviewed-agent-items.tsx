import { createFileRoute } from "@tanstack/react-router";

import { unreviewedSearch } from "@/features/items/params";
import { unreviewedOptions } from "@/features/items/queries";
import {
  UnreviewedItemsError,
  UnreviewedLoading,
} from "@/features/items/ui/components/unreviewed-states";
import { UnreviewedItemsView } from "@/features/items/ui/views/unreviewed-items-view";
import { rpcQuery } from "@/lib/orpc/query";
import { pageHead } from "@/lib/page-title";

export const Route = createFileRoute("/_owner/unreviewed-agent-items")({
  validateSearch: unreviewedSearch,
  // Choosing a row only changes the search; the list refreshes on entry.
  shouldReload: ({ cause }) => cause !== "stay",
  loader: {
    staleReloadMode: "blocking",
    handler: async ({ context }) => {
      await Promise.all([
        context.queryClient.infiniteQuery({
          ...unreviewedOptions(),
          staleTime: 0,
        }),
        context.queryClient
          .query(rpcQuery.items.review.count.queryOptions({ staleTime: 0 }))
          .catch(() => null),
      ]);
    },
  },
  pendingComponent: UnreviewedLoading,
  errorComponent: UnreviewedItemsError,
  head: () => pageHead("Unreviewed agent items"),
  component: UnreviewedItemsView,
});
