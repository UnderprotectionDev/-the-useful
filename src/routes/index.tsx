import { createFileRoute, redirect } from "@tanstack/react-router";

import { LibraryView } from "@/features/library/ui/views/library-view";
import { rpc } from "@/lib/orpc/client";

export const Route = createFileRoute("/")({
  ssr: true,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  beforeLoad: async () => {
    try {
      await rpc.library.open();
    } catch {
      redirect({ to: "/login", search: { denied: false }, throw: true });
    }
  },
  component: LibraryView,
});
