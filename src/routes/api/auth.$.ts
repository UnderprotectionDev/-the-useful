import { createFileRoute } from "@tanstack/react-router";

import { getAuth } from "@/lib/auth/auth.server";

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      ANY: ({ request }): Promise<Response> | Response =>
        getAuth()?.auth.handler(request) ??
        new Response("Sign in unavailable", { status: 503 }),
    },
  },
});
