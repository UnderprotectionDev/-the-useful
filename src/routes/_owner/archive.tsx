import { createFileRoute } from "@tanstack/react-router";

import { archivedOptions } from "@/features/items/queries";
import {
  ArchiveError,
  ArchiveView,
} from "@/features/items/ui/views/archive-view";

export const Route = createFileRoute("/_owner/archive")({
  loader: async ({ context }) => {
    await context.queryClient.infiniteQuery(archivedOptions());
  },
  pendingComponent: () => <output>Loading Archive…</output>,
  errorComponent: ArchiveError,
  component: ArchiveView,
});
