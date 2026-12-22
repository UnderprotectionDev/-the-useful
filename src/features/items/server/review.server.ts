import { ORPCError } from "@orpc/server";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { membershipReferences } from "@/features/collections/public.server";
import {
  unreviewedItem,
  unreviewedPage,
  workbenchFilter,
  workbenchInput,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  readNextWorkbenchItem,
  readWorkbenchItem,
  readWorkbenchPage,
} from "./workbench.server";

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

const withMemberships = async <T extends { id: string }>(
  tx: DatabaseTransaction,
  ownerId: string,
  entries: T[]
) => {
  const memberships = await membershipReferences(
    tx,
    ownerId,
    entries.map(({ id }) => id)
  );
  return entries.map((entry) => ({
    ...entry,
    memberships: memberships.get(entry.id) ?? [],
  }));
};

const list = ownerProcedure
  .input(workbenchInput)
  .output(unreviewedPage)
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const page = await readWorkbenchPage(tx, ownerId, rawAgentItem, input);
        return {
          ...page,
          items: await withMemberships(tx, ownerId, page.items),
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  });

// One listed Item with the Item that opens once it is reviewed, for a
// selection whose neighbours no loaded page holds.
const entry = ownerProcedure
  .input(
    workbenchFilter.extend({ id: z.uuid(), order: workbenchInput.shape.order })
  )
  .output(
    z
      .object({
        item: unreviewedItem,
        next: unreviewedItem.pick({ id: true, title: true }).nullable(),
      })
      .nullable()
  )
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(
      async (tx) => {
        const found = await readWorkbenchItem(tx, ownerId, rawAgentItem, input);
        const [listed] = found
          ? await withMemberships(tx, ownerId, [found])
          : [];
        return listed
          ? {
              item: listed,
              next: await readNextWorkbenchItem(
                tx,
                ownerId,
                rawAgentItem,
                input
              ),
            }
          : null;
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  });

export const review = { count, list, entry };
