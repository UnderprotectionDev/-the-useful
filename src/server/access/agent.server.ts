import { z } from "zod";

import { fromKeyPermissions } from "@/features/agent-access/public.server";
import {
  agentKeyConfigId,
  agentKeyRateLimitWindowMs,
  getAuth,
} from "@/lib/auth/auth.server";

const rateLimitError = z.object({
  details: z.object({ tryAgainIn: z.number().nonnegative() }),
});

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
  if (verified.error?.code === "RATE_LIMITED") {
    // Better Auth 1.7.28 returns the delay in milliseconds at runtime.
    const parsed = rateLimitError.safeParse(verified.error);
    return {
      status: "rate-limited" as const,
      retryAfterMs:
        parsed.data?.details.tryAgainIn ?? agentKeyRateLimitWindowMs,
    };
  }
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
    status: "authorized" as const,
    connectionId: key.id,
    ownerId: key.referenceId,
    token: bearer,
    ...fromKeyPermissions(key.permissions),
  };
};
