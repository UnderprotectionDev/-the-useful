import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { trashSearch } from "@/features/trash/params";
import { trashedOptions } from "@/features/trash/queries";
import { TrashError, TrashView } from "@/features/trash/ui/views/trash-view";
import { pageHead } from "@/lib/page-title";

const route = getRouteApi("/_owner/trash");
const TrashPage = () => <TrashView was={route.useSearch().was} />;

export const Route = createFileRoute("/_owner/trash")({
  validateSearch: trashSearch,
  loaderDeps: ({ search: { was } }) => ({ was }),
  loader: async ({ context, deps }) => {
    await context.queryClient.infiniteQuery(trashedOptions(deps));
  },
  pendingComponent: () => <output>Loading Trash…</output>,
  errorComponent: TrashError,
  head: () => pageHead("Trash"),
  component: TrashPage,
});
