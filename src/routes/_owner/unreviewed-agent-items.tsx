import { createFileRoute } from "@tanstack/react-router";

import {
  UnreviewedItemsError,
  UnreviewedItemsView,
} from "@/features/items/ui/views/unreviewed-items-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/unreviewed-agent-items")({
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.items.review.list.queryOptions());
  },
  pendingComponent: () => <output>Loading unreviewed agent items…</output>,
  errorComponent: UnreviewedItemsError,
  component: UnreviewedItemsView,
});
