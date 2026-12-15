import { createFileRoute } from "@tanstack/react-router";

import { downloadItemPackage } from "@/features/items/public.server";

export const Route = createFileRoute("/api/items/$itemId/package")({
  server: {
    handlers: {
      GET: async ({ request, params }) =>
        await downloadItemPackage(request, params.itemId),
    },
  },
});
