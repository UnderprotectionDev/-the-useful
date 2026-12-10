import { ORPCError } from "@orpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemVerification } from "@/db/schema/items";
import { setValidityInput } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { checkRevision } from "./item-record.server";

const retireCurrentVerification = async (
  tx: DatabaseTransaction,
  id: string
) => {
  await tx
    .update(itemVerification)
    .set({ retiredAt: sql`clock_timestamp()` })
    .where(
      and(eq(itemVerification.itemId, id), isNull(itemVerification.retiredAt))
    );
};

export const setValidity = ownerProcedure
  .input(setValidityInput)
  .output(z.object({ revision: z.number().int().nonnegative() }))
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const { id, revision, validity } = input;
    const predicate = and(eq(item.id, id), eq(item.ownerId, context.owner.id));
    return await db.transaction(async (tx) => {
      const [entry] = await tx
        .select()
        .from(item)
        .where(predicate)
        .for("update");
      checkRevision(entry, revision);
      await retireCurrentVerification(tx, id);
      if (input.validity === "verified") {
        await tx.insert(itemVerification).values({
          ...input.evidence,
          itemId: id,
          revision,
          origin: "user",
        });
      }
      const [saved] = await tx
        .update(item)
        .set({
          validity,
          revision: sql`${item.revision} + 1`,
          updatedAt: sql`clock_timestamp()`,
        })
        .where(predicate)
        .returning({ revision: item.revision });
      if (!saved) {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      return saved;
    });
  });
