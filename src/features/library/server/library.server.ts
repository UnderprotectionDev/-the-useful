import { ownerProcedure } from "@/server/access/owner-procedure.server";

export const library = ownerProcedure.handler(({ context }) => ({
  id: context.owner.id,
}));
