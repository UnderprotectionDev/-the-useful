import { createFileRoute } from "@tanstack/react-router";

import {
  UnreviewedItemsError,
  UnreviewedItemsView,
} from "@/features/items/ui/views/unreviewed-items-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/unreviewed-agent-items")({
  loader: {
    staleReloadMode: "blocking",
    handler: async ({ context }) => {
      await Promise.all([
        context.queryClient.query(
          rpcQuery.items.review.list.queryOptions({ staleTime: 0 })
        ),
        context.queryClient
          .query(rpcQuery.items.review.count.queryOptions({ staleTime: 0 }))
          .catch(() => null),
      ]);
    },
  },
  pendingComponent: () => <output>Loading unreviewed agent items…</output>,
  errorComponent: UnreviewedItemsError,
  component: UnreviewedItemsView,
});
