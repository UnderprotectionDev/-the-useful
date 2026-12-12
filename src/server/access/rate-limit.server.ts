import { MemoryRateLimiter } from "@orpc/ratelimit/memory";

// An application-wide window, independent of credential quotas. Use the
// verified principal (never a raw key or a transport/session identifier).
const applicationLimiter = new MemoryRateLimiter({
  maxRequests: 60,
  window: 60_000,
});

export const limitApplicationRequest = async (principal: {
  kind: "owner" | "agent";
  id: string;
}) => await applicationLimiter.limit(`${principal.kind}:${principal.id}`);
