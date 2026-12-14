import { ORPCError } from "@orpc/server";
import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import { apikey } from "@/db/schema/auth";
import { getAuthConfig } from "@/env.server";
import type { AgentConnection } from "@/features/agent-access/schemas";
import {
  connectionName,
  createConnectionInput,
  revokeConnectionInput,
  updateConnectionInput,
} from "@/features/agent-access/schemas";
import { ensureInitialSpaces } from "@/features/collections/public.server";
import { agentKeyConfigId, getAuth } from "@/lib/auth/auth.server";
import { hasTrustedOrigin } from "@/server/access/origin.server";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { fromKeyPermissions, toKeyPermissions } from "./permissions.server";

const summary = (key: {
  id: string;
  name: string | null;
  permissions: unknown;
}): AgentConnection => ({
  id: key.id,
  name: connectionName(key.name),
  ...fromKeyPermissions(key.permissions),
});

const requireAuth = () => {
  const configured = getAuth();
  if (!configured) {
    throw new ORPCError("UNAUTHORIZED");
  }
  return configured.auth.api;
};

const readStoredPermissions = (permissions: string | null): unknown => {
  if (permissions === null) {
    return null;
  }
  try {
    return JSON.parse(permissions);
  } catch {
    return null;
  }
};

const connectionError = (error: unknown) => {
  if (error instanceof APIError && error.status === "NOT_FOUND") {
    return new ORPCError("NOT_FOUND", { message: "Connection not found" });
  }
  return new ORPCError("INTERNAL_SERVER_ERROR");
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
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    // API key 1.7.28 applies pagination after the adapter's default 100-row
    // fetch. Read only active metadata here; Better Auth still owns all writes
    // and credential verification.
    const keys = await db
      .select({
        id: apikey.id,
        name: apikey.name,
        permissions: apikey.permissions,
      })
      .from(apikey)
      .where(
        and(
          eq(apikey.referenceId, context.owner.id),
          eq(apikey.configId, agentKeyConfigId),
          eq(apikey.enabled, true)
        )
      );
    return keys.map((key) =>
      summary({ ...key, permissions: readStoredPermissions(key.permissions) })
    );
  }),
  create: connectionProcedure
    .input(createConnectionInput)
    .handler(async ({ input, context }) => {
      const configuration = getAuthConfig();
      if (!configuration) {
        throw new ORPCError("UNAUTHORIZED");
      }
      await ensureInitialSpaces(context.owner.id);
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
        throw connectionError(error);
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
        throw connectionError(error);
      }
    }),
};
