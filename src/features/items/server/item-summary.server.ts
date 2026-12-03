import { and, desc, eq } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";

export const listItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  lifecycle: typeof item.$inferSelect.lifecycle,
  scope?: (itemId: SQLWrapper) => SQL
) => {
  const entries = await db
    .select({
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      description: item.description,
      createdAt: item.createdAt,
      previousLifecycle: item.previousLifecycle,
    })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        eq(item.lifecycle, lifecycle),
        scope?.(item.id)
      )
    )
    .orderBy(desc(item.createdAt), desc(item.id));
  return entries.map(({ createdAt, ...entry }) => ({
    ...entry,
    createdAt: createdAt.toISOString(),
  }));
};

export const listActiveItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: (itemId: SQLWrapper) => SQL
) => await listItemSummaries(db, ownerId, "active", scope);
