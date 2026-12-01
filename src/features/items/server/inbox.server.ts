import { ORPCError } from "@orpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { withoutMembership } from "@/features/collections/public.server";
import { itemSummary } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

export const inbox = ownerProcedure
  .output(z.array(itemSummary))
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const items = await db
      .select({
        id: item.id,
        title: item.title,
        itemType: item.itemType,
        description: item.description,
        createdAt: item.createdAt,
      })
      .from(item)
      .where(
        and(
          eq(item.ownerId, context.owner.id),
          eq(item.lifecycle, "active"),
          withoutMembership(db, item.id)
        )
      )
      .orderBy(desc(item.createdAt), desc(item.id));
    return items.map(({ createdAt, ...entry }) => ({
      ...entry,
      createdAt: createdAt.toISOString(),
    }));
  });
