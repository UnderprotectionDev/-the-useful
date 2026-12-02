import { ORPCError } from "@orpc/server";
import { ne } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { membershipReferences } from "@/features/collections/public.server";
import {
  relationshipInput,
  relationshipTarget,
} from "@/features/items/schemas";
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
  .output(z.array(relationshipTarget))
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(async (tx) => {
      const entries = await listActiveItemSummaries(tx, ownerId, (id) =>
        ne(id, input.sourceItemId)
      );
      const references = await membershipReferences(
        tx,
        ownerId,
        entries.map(({ id }) => id)
      );
      return entries.map((entry) => ({
        ...entry,
        memberships: references.get(entry.id) ?? [],
      }));
    });
  });
