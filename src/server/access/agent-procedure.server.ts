import { ORPCError, os } from "@orpc/server";

import { logger } from "@/server/logger.server";

const agentProcedure = os.$context<{
  ownerId: string;
  connectionId: string;
  connectionName: string;
  scopes: string[];
}>();

type LibraryScope = "read" | "create";

const hasScope = (scopes: string[], scope: LibraryScope) =>
  scopes.includes(scope);
const permissionRequired = (scope: LibraryScope) =>
  `${scope} permission required`;

export const readPermissionRequired = permissionRequired("read");
export const hasReadScope = (scopes: string[]) => hasScope(scopes, "read");

const forLibraryScope = (scope: LibraryScope) =>
  agentProcedure.use(async ({ context, next }) => {
    if (!hasScope(context.scopes, scope)) {
      throw new ORPCError("FORBIDDEN", {
        message: permissionRequired(scope),
      });
    }
    try {
      return await next();
    } catch (error) {
      if (
        error instanceof ORPCError &&
        (error.defined ||
          error.code === "NOT_FOUND" ||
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
