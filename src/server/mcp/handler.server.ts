import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { mcp, McpRegistrar } from "@orpc/mcp";
import { ORPCError, os } from "@orpc/server";
import { z } from "zod";

import { getAgentAccess } from "@/server/access/agent.server";
import { hasTrustedOrigin } from "@/server/access/origin.server";
import { limitApplicationRequest } from "@/server/access/rate-limit.server";
import { logger } from "@/server/logger.server";

const procedure = os.$context<{ scopes: string[] }>();
const testPermission = (permission: "read" | "create") =>
  procedure
    .meta(
      mcp.tool({
        description: `Check the connection's ${permission} permission. This test does not read or change Library data. Use only when explicitly requested by the user.`,
      })
    )
    .input(z.object({}))
    .handler(({ context }) => {
      if (!context.scopes.includes(permission)) {
        throw new ORPCError("FORBIDDEN", {
          message: `${permission} permission required`,
        });
      }
      return { allowed: true };
    });

const registrar = new McpRegistrar({
  test_read: testPermission("read"),
  test_create: testPermission("create"),
});

const handler = createMcpHandler(
  async ({ authInfo }) => {
    if (!authInfo) {
      throw new Error("Agent connection required");
    }
    const server = new McpServer({
      name: "the-useful-parts",
      version: "1",
    });
    await registrar.register(server, { context: { scopes: authInfo.scopes } });
    return server;
  },
  {
    maxRequestBodySize: 16 * 1024,
    onerror: () => {
      logger.warn({ operation: "mcp", code: "MCP_REQUEST_FAILED" });
    },
  }
);

const tooManyRequests = (
  retryAfterMs: number,
  code: "AGENT_KEY_RATE_LIMITED" | "APPLICATION_RATE_LIMITED"
) => {
  logger.warn({ operation: "mcp", code });
  return new Response("Too many requests", {
    status: 429,
    headers: {
      "Cache-Control": "no-store",
      "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
    },
  });
};

export const handleMcpRequest = async (request: Request) => {
  if (!hasTrustedOrigin(request)) {
    return new Response("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const access = await getAgentAccess(request.headers);
  if (!access) {
    return new Response("Unauthorized", {
      status: 401,
      headers: { "WWW-Authenticate": "Bearer", "Cache-Control": "no-store" },
    });
  }
  if (access.status === "rate-limited") {
    return tooManyRequests(access.retryAfterMs, "AGENT_KEY_RATE_LIMITED");
  }
  const limit = await limitApplicationRequest({
    kind: "agent",
    id: access.connectionId,
  });
  if (!limit.success) {
    return tooManyRequests(
      limit.reset - Date.now(),
      "APPLICATION_RATE_LIMITED"
    );
  }
  const response = await handler.fetch(request, {
    authInfo: {
      clientId: access.connectionId,
      token: access.token,
      scopes: [
        ...(access.read ? ["read"] : []),
        ...(access.create ? ["create"] : []),
      ],
    },
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
};
