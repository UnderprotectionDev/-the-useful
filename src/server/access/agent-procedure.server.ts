import { ORPCError, os } from "@orpc/server";

import { logger } from "@/server/logger.server";

export const agentProcedure = os.$context<{
  ownerId: string;
  connectionId: string;
  scopes: string[];
}>();

export const readPermissionRequired = "read permission required";
export const hasReadScope = (scopes: string[]) => scopes.includes("read");

const forLibraryScope = (scope: "read" | "create") =>
  agentProcedure.use(async ({ context, next }) => {
    if (!context.scopes.includes(scope)) {
      throw new ORPCError("FORBIDDEN", {
        message: `${scope} permission required`,
      });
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
      logger.warn({
        operation: "mcp",
        code:
          scope === "read" ? "LIBRARY_READ_FAILED" : "LIBRARY_CREATE_FAILED",
      });
      throw new ORPCError("SERVICE_UNAVAILABLE", {
        message: "Library temporarily unavailable.",
      });
    }
  });

export const agentReadProcedure = forLibraryScope("read");
export const agentCreateProcedure = forLibraryScope("create");
