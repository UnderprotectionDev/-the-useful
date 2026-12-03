import { createFileRoute } from "@tanstack/react-router";

import {
  ArchiveError,
  ArchiveView,
} from "@/features/items/ui/views/archive-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/archive")({
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.items.archived.queryOptions());
  },
  pendingComponent: () => <output>Loading Archive…</output>,
  errorComponent: ArchiveError,
  component: ArchiveView,
});
