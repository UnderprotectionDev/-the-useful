import { createFileRoute } from "@tanstack/react-router";

import { downloadCollectionPackage } from "@/features/export/public.server";

export const Route = createFileRoute("/api/collections/$collectionId/package")({
  server: {
    handlers: {
      GET: async ({ request, params }) =>
        await downloadCollectionPackage(request, params.collectionId),
    },
  },
});
