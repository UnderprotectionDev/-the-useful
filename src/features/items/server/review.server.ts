import { ORPCError } from "@orpc/server";
import { and, desc, eq, like, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { membershipReferences } from "@/features/collections/public.server";
import { unreviewedItem } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { itemPreviewAssetId } from "./item-summary.server";

const unreviewed = (ownerId: string) =>
  and(
    eq(item.ownerId, ownerId),
    eq(item.lifecycle, "active"),
    eq(item.maturity, "raw"),
    like(item.origin, "agent:%")
  );

const count = ownerProcedure
  .output(z.int().nonnegative())
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    return await db.$count(item, unreviewed(context.owner.id));
  });

const list = ownerProcedure
  .output(unreviewedItem.array())
  .handler(async ({ context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const entries = await tx
          .select({
            id: item.id,
            title: item.title,
            itemType: item.itemType,
            description: sql<string | null>`left(${item.description}, 500)`,
            previewAssetId: itemPreviewAssetId(tx, ownerId),
            origin: item.origin,
            revision: item.revision,
          })
          .from(item)
          .where(unreviewed(ownerId))
          .orderBy(desc(item.createdAt), desc(item.id));
        if (entries.length === 0) {
          return [];
        }
        const memberships = await membershipReferences(
          tx,
          ownerId,
          entries.map(({ id }) => id)
        );
        return entries.map((entry) => ({
          ...entry,
          memberships: memberships.get(entry.id) ?? [],
        }));
      },
      { isolationLevel: "repeatable read" }
    );
  });

export const review = { count, list };
