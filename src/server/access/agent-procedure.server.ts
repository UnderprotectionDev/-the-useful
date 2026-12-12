import { ORPCError, os } from "@orpc/server";

import { logger } from "@/server/logger.server";

export const agentProcedure = os.$context<{
  ownerId: string;
  scopes: string[];
}>();

export const readPermissionRequired = "read permission required";
export const hasReadScope = (scopes: string[]) => scopes.includes("read");

export const agentReadProcedure = agentProcedure.use(
  async ({ context, next }) => {
    if (!hasReadScope(context.scopes)) {
      throw new ORPCError("FORBIDDEN", { message: readPermissionRequired });
    }
    try {
      return await next();
    } catch (error) {
      if (
        error instanceof ORPCError &&
        (error.code === "NOT_FOUND" ||
          error.code === "CONFLICT" ||
          error.code === "BAD_REQUEST")
      ) {
        throw error;
      }
      logger.warn({ operation: "mcp", code: "LIBRARY_READ_FAILED" });
      throw new ORPCError("SERVICE_UNAVAILABLE", {
        message: "Library temporarily unavailable.",
      });
    }
  }
);
