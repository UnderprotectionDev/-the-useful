import { ORPCError } from "@orpc/server";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { membershipReferences } from "@/features/collections/public.server";
import { unreviewedItem } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { listInboxItems } from "./item-summary.server";

// Raw Items an Agent connection added; Membership plays no part.
const rawAgentItem = () =>
  and(eq(item.maturity, "raw"), like(item.origin, "agent:%"));

const unreviewed = (ownerId: string) =>
  and(eq(item.ownerId, ownerId), eq(item.lifecycle, "active"), rawAgentItem());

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
        const entries = await listInboxItems(tx, ownerId, rawAgentItem);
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
