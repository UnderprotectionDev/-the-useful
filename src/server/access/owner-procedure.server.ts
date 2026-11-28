import { ORPCError, os } from "@orpc/server";

import { getOwner } from "@/server/access/owner.server";
import type { RpcContext } from "@/server/request-context.server";

export const ownerProcedure = os
  .$context<RpcContext>()
  .use(async ({ context, next }) => {
    const owner = await getOwner(context.request.headers);
    if (!owner) {
      throw new ORPCError("UNAUTHORIZED");
    }
    return await next({ context: { owner } });
  });
