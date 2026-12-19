import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { trashSearch } from "@/features/trash/params";
import { TrashError, TrashView } from "@/features/trash/ui/views/trash-view";
import { rpcQuery } from "@/lib/orpc/query";

const route = getRouteApi("/_owner/trash");
const TrashPage = () => <TrashView was={route.useSearch().was} />;

export const Route = createFileRoute("/_owner/trash")({
  validateSearch: trashSearch,
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.items.trashed.queryOptions());
  },
  pendingComponent: () => <output>Loading Trash…</output>,
  errorComponent: TrashError,
  component: TrashPage,
});
