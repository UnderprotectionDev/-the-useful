import { ORPCError } from "@orpc/server";
import type { SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { withoutMembership } from "@/features/collections/public.server";
import { itemSelectionLimit } from "@/features/collections/schemas";
import {
  inboxItem,
  inboxPage,
  workbenchFilter,
  workbenchInput,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { createdOrder, summaryScope } from "./item-summary.server";
import {
  readWorkbenchItem,
  readWorkbenchPage,
  savedBy,
} from "./workbench.server";

const database = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};

const unfiled =
  (db: Pick<DatabaseTransaction, "select">) => (itemId: SQLWrapper) =>
    withoutMembership(db, itemId);

export const inbox = ownerProcedure
  .input(workbenchInput)
  .output(inboxPage)
  .handler(
    async ({ context, input }) =>
      await database().transaction(
        async (tx) =>
          await readWorkbenchPage(tx, context.owner.id, unfiled(tx), input),
        { isolationLevel: "repeatable read", accessMode: "read only" }
      )
  );

export const inboxEntry = ownerProcedure
  .input(workbenchFilter.extend({ id: z.uuid() }))
  .output(inboxItem.nullable())
  .handler(async ({ context, input }) => {
    const db = database();
    return await readWorkbenchItem(db, context.owner.id, unfiled(db), input);
  });

// Every Item in the Inbox from the top of the shown order, so a selection can
// cover the whole list and not only the loaded pages.
export const inboxIds = ownerProcedure
  .input(workbenchInput.omit({ after: true }))
  .output(z.uuid().array())
  .handler(async ({ context, input }) => {
    const db = database();
    const rows = await db
      .select({ id: item.id })
      .from(item)
      .where(
        summaryScope(
          context.owner.id,
          "active",
          savedBy(unfiled(db), input.origin)
        )
      )
      .orderBy(...createdOrder[input.order])
      .limit(itemSelectionLimit);
    return rows.map(({ id }) => id);
  });
