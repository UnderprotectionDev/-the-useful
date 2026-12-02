import { ORPCError } from "@orpc/server";
import { ne } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { itemSummary, relationshipInput } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { listActiveItemSummaries } from "./item-summary.server";
import { insertRelationship } from "./relationship-record.server";

export const addRelationship = ownerProcedure
  .input(relationshipInput)
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    await db.transaction(async (tx) => {
      await insertRelationship(tx, context.owner.id, input);
    });
  });

export const relationshipTargets = ownerProcedure
  .input(z.object({ sourceItemId: z.uuid() }))
  .output(z.array(itemSummary))
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return await listActiveItemSummaries(db, context.owner.id, (id) =>
      ne(id, input.sourceItemId)
    );
  });
