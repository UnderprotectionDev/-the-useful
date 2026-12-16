import { createFileRoute } from "@tanstack/react-router";

import { downloadLibraryExport } from "@/features/settings/public.server";

export const Route = createFileRoute("/api/export")({
  server: {
    handlers: {
      GET: async ({ request }) => await downloadLibraryExport(request),
    },
  },
});
