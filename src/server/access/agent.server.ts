import { fromKeyPermissions } from "@/features/agent-access/public.server";
import { agentKeyConfigId, getAuth } from "@/lib/auth/auth.server";

// No owner cookies or cached MCP session state participate in this check.
// Every new agent HTTP request is reverified against Better Auth's database.
export const getAgentAccess = async (headers: Headers) => {
  const bearer = /^Bearer (?<token>[^\s]+)$/iu.exec(
    headers.get("authorization") ?? ""
  )?.groups?.token;
  const configured = getAuth();
  if (bearer === undefined || !configured) {
    return null;
  }
  const verified = await configured.auth.api.verifyApiKey({
    body: { configId: agentKeyConfigId, key: bearer },
  });
  const { key } = verified;
  if (
    !verified.valid ||
    !key ||
    !key.enabled ||
    !(await configured.isOwner(key.referenceId))
  ) {
    return null;
  }
  return {
    connectionId: key.id,
    ownerId: key.referenceId,
    token: bearer,
    ...fromKeyPermissions(key.permissions),
  };
};
