import { createFileRoute } from "@tanstack/react-router";

import { handleAgentAssetDownload } from "@/server/http/agent-download.server";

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
