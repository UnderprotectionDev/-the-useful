import { ORPCError, os } from "@orpc/server";

import { hasTrustedOrigin } from "@/server/access/origin.server";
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
    // RPC calls arrive as POST. GET and HEAD are document requests whose loaders
    // call procedures directly; another site may link to those pages.
    if (
      !["GET", "HEAD"].includes(context.request.method) &&
      !hasTrustedOrigin(context.request)
    ) {
      throw new ORPCError("FORBIDDEN", { message: "Untrusted origin" });
    }
    return await next({ context: { owner: access.owner } });
  });
