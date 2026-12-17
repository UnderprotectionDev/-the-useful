import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { withoutMembership } from "@/features/collections/public.server";
import { inboxItem } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { listInboxItems } from "./item-summary.server";

export const inbox = ownerProcedure
  .output(z.array(inboxItem))
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return await db.transaction(
      async (tx) =>
        await listInboxItems(tx, context.owner.id, (itemId) =>
          withoutMembership(tx, itemId)
        ),
      { isolationLevel: "repeatable read" }
    );
  });
