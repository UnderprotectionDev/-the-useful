import { ORPCError } from "@orpc/server";
import { and, count, eq, ne, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { membershipReferences } from "@/features/collections/public.server";
import {
  allItemPage,
  allItemsInput,
  itemPageSize,
} from "@/features/items/schemas";
import type { AllItemCounts, AllItemsFilter } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  browseActiveItemSummaries,
  readGalleryItemPreviews,
} from "./item-summary.server";

// "All" and each type list current Items; Deprecated ones are listed apart.
const filterScope = (filter: AllItemsFilter | undefined) => {
  if (filter === "deprecated") {
    return () => eq(item.validity, "deprecated");
  }
  const current = ne(item.validity, "deprecated");
  return filter === undefined
    ? () => current
    : () => and(current, eq(item.itemType, filter)) ?? current;
};

const readCounts = async (
  tx: Pick<DatabaseTransaction, "select">,
  ownerId: string
): Promise<AllItemCounts> => {
  const deprecated = sql<boolean>`${item.validity} = 'deprecated'`;
  const rows = await tx
    .select({ itemType: item.itemType, deprecated, count: count() })
    .from(item)
    .where(and(eq(item.ownerId, ownerId), eq(item.lifecycle, "active")))
    .groupBy(item.itemType, deprecated);
  const counts: AllItemCounts = {
    total: 0,
    current: 0,
    deprecated: 0,
    types: {
      Reference: 0,
      Recipe: 0,
      "Reusable Part": 0,
      Principle: 0,
      Note: 0,
    },
  };
  for (const row of rows) {
    counts.total += row.count;
    if (row.deprecated) {
      counts.deprecated += row.count;
    } else {
      counts.current += row.count;
      if (row.itemType !== null) {
        counts.types[row.itemType] += row.count;
      }
    }
  }
  return counts;
};

export const allItems = ownerProcedure
  .input(allItemsInput)
  .output(allItemPage)
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const [result, counts] = await Promise.all([
          browseActiveItemSummaries(
            tx,
            ownerId,
            filterScope(input.type),
            input.page,
            itemPageSize,
            input.order
          ),
          readCounts(tx, ownerId),
        ]);
        const ids = result.items.map(({ id }) => id);
        const [references, gallery] = await Promise.all([
          membershipReferences(tx, ownerId, ids),
          readGalleryItemPreviews(tx, ownerId, ids, true),
        ]);
        return {
          ...result,
          gallery,
          counts,
          items: result.items.map((entry) => ({
            ...entry,
            memberships: references.get(entry.id) ?? [],
          })),
        };
      },
      { isolationLevel: "repeatable read" }
    );
  });
