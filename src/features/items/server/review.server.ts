import { ORPCError } from "@orpc/server";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { readSnapshot } from "@/db/read-snapshot.server";
import { item } from "@/db/schema/items";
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

const list = ownerProcedure
  .input(workbenchInput)
  .output(unreviewedPage)
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await readWorkbenchPage(db, ownerId, rawAgentItem, input, true);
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
    return await readSnapshot(db, async (tx) => {
      const [found, next] = await Promise.all([
        readWorkbenchItem(tx, ownerId, rawAgentItem, input, true),
        readNextWorkbenchItem(tx, ownerId, rawAgentItem, input),
      ]);
      return found ? { item: found, next } : null;
    });
  });

export const review = { count, list, entry };
