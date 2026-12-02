import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { withoutMembership } from "@/features/collections/public.server";
import { itemSummary } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { listActiveItemSummaries } from "./item-summary.server";

export const inbox = ownerProcedure
  .output(z.array(itemSummary))
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return await listActiveItemSummaries(db, context.owner.id, (itemId) =>
      withoutMembership(db, itemId)
    );
  });
