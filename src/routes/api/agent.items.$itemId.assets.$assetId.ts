import { createFileRoute } from "@tanstack/react-router";

import { handleAgentAssetDownload } from "@/features/items/public.server";

export const Route = createFileRoute(
  "/api/agent/items/$itemId/assets/$assetId"
)({
  server: {
    handlers: {
      GET: async ({ request, params }) =>
        await handleAgentAssetDownload(request, params),
    },
  },
});
