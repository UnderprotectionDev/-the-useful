import { createFileRoute } from "@tanstack/react-router";

import { TrashError, TrashView } from "@/features/trash/ui/views/trash-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/trash")({
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.items.trashed.queryOptions());
  },
  pendingComponent: () => <output>Loading Trash…</output>,
  errorComponent: TrashError,
  component: TrashView,
});
