import { createFileRoute } from "@tanstack/react-router";

import { LibraryView } from "@/features/library/ui/views/library-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/")({
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.collections.list.queryOptions());
  },
  component: LibraryView,
});
