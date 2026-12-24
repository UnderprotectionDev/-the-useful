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

// API key 1.7.28 applies pagination after the adapter's default 100-row
// fetch. Read only active metadata here; Better Auth still owns all writes
// and credential verification.
const activeKeys = async (ownerId: string) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db
    .select({
      id: apikey.id,
      name: apikey.name,
      permissions: apikey.permissions,
    })
    .from(apikey)
    .where(
      and(
        eq(apikey.referenceId, ownerId),
        eq(apikey.configId, agentKeyConfigId),
        eq(apikey.enabled, true)
      )
    );
};

export const agentAccess = {
  list: ownerProcedure.handler(async ({ context }) => {
    const keys = await activeKeys(context.owner.id);
    return keys.map((key) =>
      summary({ ...key, permissions: readStoredPermissions(key.permissions) })
    );
  }),
  create: ownerProcedure
    .input(createConnectionInput)
    .handler(async ({ input, context }) => {
      const configuration = getAuthConfig();
      if (!configuration) {
        throw new ORPCError("UNAUTHORIZED");
      }
      const existing = await activeKeys(context.owner.id);
      if (existing.some(({ name }) => name === input.name)) {
        throw new ORPCError("CONFLICT", {
          message: `${input.name} already exists. Choose another name.`,
        });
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
  update: ownerProcedure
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
  revoke: ownerProcedure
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
