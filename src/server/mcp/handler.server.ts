import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { mcp, McpRegistrar } from "@orpc/mcp";
import { z } from "zod";

import {
  agentUsageInstructions,
  toKeyPermissions,
} from "@/features/agent-access/public.server";
import { agentCollections } from "@/features/collections/procedures.server";
import {
  createItemTool,
  readItemTool,
  registerInspectImage,
  reviseItemTool,
} from "@/features/items/public.server";
import { searchLibraryTool } from "@/features/search/procedures.server";
import { authorizeAgentRequest } from "@/server/access/agent-http.server";
import {
  agentCreateProcedure,
  agentReadProcedure,
} from "@/server/access/agent-procedure.server";
import { logger } from "@/server/logger.server";

const testPermission = (permission: "read" | "create") =>
  (permission === "read" ? agentReadProcedure : agentCreateProcedure)
    .meta(
      mcp.tool({
        description: `Check the connection's ${permission} permission. This test does not read or change Library data. Use only when explicitly requested by the user.`,
      })
    )
    .input(z.object({}))
    .handler(() => ({ allowed: true }));

const registrar = new McpRegistrar({
  test_read: testPermission("read"),
  test_create: testPermission("create"),
  ...agentCollections,
  search_library: searchLibraryTool,
  read_item: readItemTool,
  create_item: createItemTool,
  revise_item: reviseItemTool,
});

const handler = createMcpHandler(
  async ({ authInfo }) => {
    const ownerId = authInfo?.extra?.ownerId;
    const connectionName = authInfo?.extra?.connectionName;
    if (
      !authInfo ||
      typeof ownerId !== "string" ||
      typeof connectionName !== "string"
    ) {
      throw new Error("Agent connection required");
    }
    const server = new McpServer(
      { name: "the-useful-parts", version: "1" },
      { instructions: agentUsageInstructions }
    );
    const context = {
      scopes: authInfo.scopes,
      ownerId,
      connectionId: authInfo.clientId,
      connectionName,
    };
    await registrar.register(server, { context });
    registerInspectImage(server, context);
    return server;
  },
  {
    // Fits one maximum-length (1,000,000 character) text or code entry.
    maxRequestBodySize: 4 * 1024 * 1024,
    onerror: () => {
      logger.warn({ operation: "mcp", code: "MCP_REQUEST_FAILED" });
    },
  }
);

export const handleMcpRequest = async (request: Request) => {
  const access = await authorizeAgentRequest(request, "mcp");
  if (access instanceof Response) {
    return access;
  }
  const response = await handler.fetch(request, {
    authInfo: {
      clientId: access.connectionId,
      token: access.token,
      scopes: toKeyPermissions(access).library,
      extra: { ownerId: access.ownerId, connectionName: access.connectionName },
    },
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
};
