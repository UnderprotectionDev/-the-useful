import { createFileRoute } from "@tanstack/react-router";

import { downloadLibraryExport } from "@/features/export/public.server";

export const Route = createFileRoute("/api/export")({
  server: {
    handlers: {
      GET: async ({ request }) => await downloadLibraryExport(request),
    },
  },
});
