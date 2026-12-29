import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, relationship } from "@/db/schema/items";
import { listedSuccessors } from "@/features/items/schemas";
import type { ItemSuccessor } from "@/features/items/schemas";

export const successorFields = {
  supersededItemId: relationship.targetItemId,
  id: item.id,
  title: item.title,
  scope: item.scope,
  lifecycle: sql<ItemSuccessor["lifecycle"]>`${item.lifecycle}`.as(
    "successor_lifecycle"
  ),
  validity: item.validity,
  origin: relationship.origin,
};

// Direct successors only: chains are not followed and Trashed ones never
// count. Active Items that are not Deprecated lead, then Title and id decide.
export const successorRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  itemIds: readonly string[]
) =>
  db
    .select(successorFields)
    .from(relationship)
    .innerJoin(item, eq(item.id, relationship.sourceItemId))
    .where(
      and(
        eq(item.ownerId, ownerId),
        ne(item.lifecycle, "trashed"),
        eq(relationship.type, "supersedes"),
        inArray(relationship.targetItemId, [...itemIds])
      )
    )
    .orderBy(
      sql`(${item.lifecycle} = 'active' AND ${item.validity} <> 'deprecated') DESC`,
      asc(item.title),
      asc(item.id)
    );

export const asItemSuccessor = ({
  supersededItemId: _,
  ...successor
}: Awaited<ReturnType<typeof successorRows>>[number]): ItemSuccessor =>
  successor;

export const summarizeItemSuccessors = (successors: ItemSuccessor[] = []) => ({
  supersededBy: successors.slice(0, listedSuccessors),
  supersededByCount: successors.length,
});

// The ordered successors of each given Item, with their full scope. An Item
// that nothing supersedes has no entry.
export const listItemSuccessors = async (
  ownerId: string,
  itemIds: readonly string[]
) => {
  const successors = new Map<string, ItemSuccessor[]>();
  if (itemIds.length === 0) {
    return successors;
  }
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  for (const row of await successorRows(db, ownerId, itemIds)) {
    const entries = successors.get(row.supersededItemId) ?? [];
    entries.push(asItemSuccessor(row));
    successors.set(row.supersededItemId, entries);
  }
  return successors;
};
