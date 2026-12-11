import { ORPCError } from "@orpc/server";
import { APIError } from "better-auth/api";

import { getAuthConfig } from "@/env.server";
import type { AgentConnection } from "@/features/agent-access/schemas";
import {
  createConnectionInput,
  revokeConnectionInput,
  updateConnectionInput,
} from "@/features/agent-access/schemas";
import { agentKeyConfigId, getAuth } from "@/lib/auth/auth.server";
import { hasTrustedOrigin } from "@/server/access/origin.server";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { fromKeyPermissions, toKeyPermissions } from "./permissions.server";

const summary = (key: {
  id: string;
  name: string | null;
  permissions: Record<string, string[]> | null;
}): AgentConnection => ({
  id: key.id,
  name: key.name ?? "Unnamed connection",
  ...fromKeyPermissions(key.permissions),
});

const requireAuth = () => {
  const configured = getAuth();
  if (!configured) {
    throw new ORPCError("UNAUTHORIZED");
  }
  return configured.auth.api;
};

// Browser mutation requests must originate from the application's own origin.
const connectionProcedure = ownerProcedure.use(async ({ context, next }) => {
  if (!hasTrustedOrigin(context.request)) {
    throw new ORPCError("FORBIDDEN");
  }
  return await next();
});

export const agentAccess = {
  list: ownerProcedure.handler(async ({ context }) => {
    // Top-level GET navigation may be cross-site, but a cross-origin fetch may not.
    if (
      context.request.headers.has("origin") &&
      !hasTrustedOrigin(context.request)
    ) {
      throw new ORPCError("FORBIDDEN");
    }
    const { apiKeys } = await requireAuth().listApiKeys({
      headers: context.request.headers,
      query: { configId: agentKeyConfigId },
    });
    return apiKeys.filter((key) => key.enabled).map(summary);
  }),
  create: connectionProcedure
    .input(createConnectionInput)
    .handler(async ({ input, context }) => {
      const configuration = getAuthConfig();
      if (!configuration) {
        throw new ORPCError("UNAUTHORIZED");
      }
      const key = await requireAuth().createApiKey({
        body: {
          configId: agentKeyConfigId,
          userId: context.owner.id,
          name: input.name,
          permissions: toKeyPermissions(input),
        },
      });
      return {
        connection: summary(key),
        credential: key.key,
        endpoint: new URL("/api/mcp", configuration.BETTER_AUTH_URL).href,
      };
    }),
  update: connectionProcedure
    .input(updateConnectionInput)
    .handler(async ({ input, context }) => {
      try {
        const key = await requireAuth().updateApiKey({
          body: {
            configId: agentKeyConfigId,
            keyId: input.id,
            userId: context.owner.id,
            permissions: toKeyPermissions(input),
          },
        });
        return summary(key);
      } catch (error) {
        if (error instanceof APIError && error.status === "NOT_FOUND") {
          throw new ORPCError("NOT_FOUND", { message: "Connection not found" });
        }
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
    }),
  revoke: connectionProcedure
    .input(revokeConnectionInput)
    .handler(async ({ input, context }) => {
      try {
        // Retain the connection identity for Origin attribution, but never
        // enable a revoked credential through the owner management API.
        await requireAuth().updateApiKey({
          body: {
            configId: agentKeyConfigId,
            keyId: input.id,
            userId: context.owner.id,
            enabled: false,
          },
        });
      } catch (error) {
        if (error instanceof APIError && error.status === "NOT_FOUND") {
          throw new ORPCError("NOT_FOUND", { message: "Connection not found" });
        }
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
    }),
};
