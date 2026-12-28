import { createFileRoute } from "@tanstack/react-router";

import { archivedOptions } from "@/features/items/queries";
import {
  ArchiveError,
  ArchiveView,
} from "@/features/items/ui/views/archive-view";
import { pageHead } from "@/lib/page-title";

export const Route = createFileRoute("/_owner/archive")({
  loader: async ({ context }) => {
    await context.queryClient.infiniteQuery(archivedOptions());
  },
  pendingComponent: () => <output>Loading Archive…</output>,
  errorComponent: ArchiveError,
  head: () => pageHead("Archive"),
  component: ArchiveView,
});
