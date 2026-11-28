import { createFileRoute } from "@tanstack/react-router";

import { downloadAsset } from "@/features/assets/public.server";

export const Route = createFileRoute("/api/assets/$assetId")({
  server: {
    handlers: {
      GET: async ({ request, params }) =>
        await downloadAsset(request, params.assetId),
    },
  },
});
