import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows } from "@/db/json-rows.server";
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
  itemIds: readonly string[] | SQL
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
        inArray(
          relationship.targetItemId,
          "length" in itemIds ? [...itemIds] : sql`(${itemIds})`
        )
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

type SuccessorRow = Parameters<typeof asItemSuccessor>[0];

// The successor rows of the Items a snapshot selects, read along with them.
export const itemSuccessorSnapshot = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  itemIds: SQL
) =>
  jsonRows<SuccessorRow>(successorRows(db, ownerId, itemIds), successorFields);

// Ordered successors by superseded Item. One that nothing supersedes has no
// entry.
export const groupItemSuccessors = (rows: readonly SuccessorRow[]) => {
  const successors = new Map<string, ItemSuccessor[]>();
  for (const row of rows) {
    const entries = successors.get(row.supersededItemId) ?? [];
    entries.push(asItemSuccessor(row));
    successors.set(row.supersededItemId, entries);
  }
  return successors;
};

export const listItemSuccessors = async (
  ownerId: string,
  itemIds: readonly string[]
) => {
  if (itemIds.length === 0) {
    return groupItemSuccessors([]);
  }
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return groupItemSuccessors(await successorRows(db, ownerId, itemIds));
};
