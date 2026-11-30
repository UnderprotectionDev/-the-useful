import { ORPCError, os } from "@orpc/server";

import { getOwnerAccess } from "@/server/access/owner.server";
import type { RpcContext } from "@/server/request-context.server";

export const ownerProcedure = os
  .$context<RpcContext>()
  .use(async ({ context, next }) => {
    const access = await getOwnerAccess(context.request.headers);
    if (access.status === "denied") {
      throw new ORPCError("FORBIDDEN");
    }
    if (access.status !== "owner") {
      throw new ORPCError("UNAUTHORIZED", {
        message:
          access.status === "expired" ? "Session expired" : "Sign in required",
      });
    }
    return await next({ context: { owner: access.owner } });
  });
