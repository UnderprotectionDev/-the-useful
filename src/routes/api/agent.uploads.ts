import { createFileRoute } from "@tanstack/react-router";

import { handleAgentUpload } from "@/features/assets/public.server";

export const Route = createFileRoute("/api/agent/uploads")({
  server: {
    handlers: { POST: async ({ request }) => await handleAgentUpload(request) },
  },
});
