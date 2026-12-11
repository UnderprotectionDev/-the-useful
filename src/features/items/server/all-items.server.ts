import { ORPCError } from "@orpc/server";

import { getDatabase } from "@/db/client.server";
import { membershipReferences } from "@/features/collections/public.server";
import { allItemPage, itemPageInput } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { browseActiveItemSummaries } from "./item-summary.server";

export const allItems = ownerProcedure
  .input(itemPageInput)
  .output(allItemPage)
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const result = await browseActiveItemSummaries(
          tx,
          ownerId,
          undefined,
          input.page
        );
        const references = await membershipReferences(
          tx,
          ownerId,
          result.items.map(({ id }) => id)
        );
        return {
          ...result,
          items: result.items.map((entry) => ({
            ...entry,
            memberships: references.get(entry.id) ?? [],
          })),
        };
      },
      { isolationLevel: "repeatable read" }
    );
  });
