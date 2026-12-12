import { logger } from "@/server/logger.server";

import { getAgentAccess } from "./agent.server";
import { hasTrustedOrigin } from "./origin.server";
import { limitApplicationRequest } from "./rate-limit.server";

export const authorizeAgentRequest = async (
  request: Request,
  operation: string
) => {
  const headers = { "Cache-Control": "no-store" };
  if (!hasTrustedOrigin(request)) {
    return new Response("Forbidden", { status: 403, headers });
  }
  const access = await getAgentAccess(request.headers);
  if (access.status === "unavailable") {
    logger.warn({ operation, code: "AGENT_AUTH_UNAVAILABLE" });
    return new Response("Library temporarily unavailable.", {
      status: 503,
      headers,
    });
  }
  if (access.status === "denied") {
    return new Response("Unauthorized", {
      status: 401,
      headers: { ...headers, "WWW-Authenticate": "Bearer" },
    });
  }
  const limit = await limitApplicationRequest({
    kind: "agent",
    id: access.connectionId,
  });
  if (!limit.success) {
    logger.warn({ operation, code: "APPLICATION_RATE_LIMITED" });
    return new Response("Too many requests", {
      status: 429,
      headers: {
        ...headers,
        "Retry-After": String(
          Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))
        ),
      },
    });
  }
  return access;
};
