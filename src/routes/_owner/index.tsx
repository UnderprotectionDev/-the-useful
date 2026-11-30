import { createFileRoute } from "@tanstack/react-router";

import { LibraryView } from "@/features/library/ui/views/library-view";

export const Route = createFileRoute("/_owner/")({
  component: LibraryView,
});
