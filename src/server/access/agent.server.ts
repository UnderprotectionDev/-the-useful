import { fromKeyPermissions } from "@/features/agent-access/public.server";
import { connectionName } from "@/features/agent-access/schemas";
import {
  agentKeyConfigId,
  agentKeyStorageUnavailable,
  getAuth,
} from "@/lib/auth/auth.server";

// No owner cookies or cached MCP session state participate in this check.
// Every new agent HTTP request is reverified against Better Auth's database.
export const getAgentAccess = async (headers: Headers) => {
  const bearer = /^Bearer (?<token>[^\s]+)$/iu.exec(
    headers.get("authorization") ?? ""
  )?.groups?.token;
  if (bearer === undefined) {
    return { status: "denied" } as const;
  }
  try {
    const configured = getAuth();
    if (!configured) {
      return { status: "denied" } as const;
    }
    const verified = await configured.auth.api.verifyApiKey({
      body: { configId: agentKeyConfigId, key: bearer },
    });
    if (verified.error?.code === agentKeyStorageUnavailable) {
      return { status: "unavailable" } as const;
    }
    const { key } = verified;
    if (
      !verified.valid ||
      !key ||
      !key.enabled ||
      !(await configured.isOwner(key.referenceId))
    ) {
      return { status: "denied" } as const;
    }
    return {
      status: "allowed" as const,
      connectionId: key.id,
      connectionName: connectionName(key.name),
      ownerId: key.referenceId,
      token: bearer,
      ...fromKeyPermissions(key.permissions),
    };
  } catch {
    return { status: "unavailable" } as const;
  }
};
