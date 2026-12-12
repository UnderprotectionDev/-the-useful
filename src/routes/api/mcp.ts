import { createFileRoute } from "@tanstack/react-router";

import { handleMcpRequest } from "@/server/mcp/handler.server";

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      ANY: async ({ request }) => await handleMcpRequest(request),
    },
  },
});
