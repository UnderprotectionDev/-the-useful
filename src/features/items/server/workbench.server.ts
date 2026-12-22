import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { originName } from "@/features/items/schemas";
import type {
  ItemOrder,
  WorkbenchCounts,
  WorkbenchInput,
  WorkbenchPosition,
} from "@/features/items/schemas";

import {
  createdOrder,
  pageItemSummaries,
  readGalleryItemPreviews,
  summaryScope,
} from "./item-summary.server";

// Active Items in `scope` for the list-and-preview workbench shared by the
// Inbox and Unreviewed agent items.
type Database = Pick<DatabaseTransaction, "select">;
const ownerName = originName("user");
type Scope = (itemId: SQLWrapper) => SQL | undefined;

// Origins are listed by name, so one name can cover an Agent and an AI service.
export const savedBy = (scope: Scope, name: string | undefined): Scope =>
  name === undefined
    ? scope
    : (itemId) =>
        and(
          scope(itemId),
          inArray(item.origin, [
            ...(name === ownerName ? (["user"] as const) : []),
            `agent:${name}` as const,
            `ai:${name}` as const,
          ])
        );

const readItems = async (
  db: Database,
  ownerId: string,
  options: Parameters<typeof pageItemSummaries>[2]
) => {
  const { items, hasNext } = await pageItemSummaries(db, ownerId, options);
  const gallery = await readGalleryItemPreviews(
    db,
    ownerId,
    items.map(({ id }) => id),
    true
  );
  const previews = new Map(gallery.map((preview) => [preview.id, preview]));
  return {
    items: items.flatMap((entry) => {
      const preview = previews.get(entry.id);
      return preview ? [{ ...entry, preview }] : [];
    }),
    hasNext,
  };
};

const follows = (from: SQL, order: ItemOrder) => {
  const position = sql`(${item.createdAt}, ${item.id})`;
  return order === "oldest"
    ? sql`${position} > ${from}`
    : sql`${position} < ${from}`;
};

const readPosition = async (
  db: Database,
  id: string
): Promise<WorkbenchPosition | null> => {
  const [row] = await db
    .select({
      id: item.id,
      createdAt: sql<string>`to_char(${item.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(item)
    .where(eq(item.id, id));
  return row ?? null;
};

const readCounts = async (
  db: Database,
  ownerId: string,
  scope: Scope
): Promise<WorkbenchCounts> => {
  const rows = await db
    .select({ origin: item.origin, count: count() })
    .from(item)
    .where(summaryScope(ownerId, "active", scope))
    .groupBy(item.origin);
  const origins = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    const name = originName(row.origin);
    origins.set(name, (origins.get(name) ?? 0) + row.count);
    total += row.count;
  }
  return {
    total,
    origins: [...origins]
      .map(([name, value]) => ({ name, count: value }))
      // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
      .sort(
        (a, b) =>
          Number(b.name === ownerName) - Number(a.name === ownerName) ||
          a.name.localeCompare(b.name)
      ),
  };
};

export const readWorkbenchPage = async (
  db: Database,
  ownerId: string,
  scope: Scope,
  { after, origin, order }: WorkbenchInput
) => {
  const { items, hasNext } = await readItems(db, ownerId, {
    scope: (itemId) =>
      and(
        savedBy(scope, origin)(itemId),
        after === undefined
          ? undefined
          : follows(
              sql`(${after.createdAt}::timestamptz, ${after.id}::uuid)`,
              order
            )
      ),
    page: 0,
    order: createdOrder[order],
  });
  const last = items.at(-1);
  return {
    items,
    next: hasNext && last ? await readPosition(db, last.id) : null,
    counts: await readCounts(db, ownerId, scope),
  };
};

// One Item of the list by identity, for a link to an Item no loaded page holds.
export const readWorkbenchItem = async (
  db: Database,
  ownerId: string,
  scope: Scope,
  { id, origin }: { id: string; origin?: string }
) => {
  const { items } = await readItems(db, ownerId, {
    scope: (itemId) => and(savedBy(scope, origin)(itemId), eq(itemId, id)),
    page: 0,
    pageSize: 1,
    order: createdOrder.newest,
  });
  return items.at(0) ?? null;
};

// The Item after `id` in the list or, at its end, the one before it.
export const readNextWorkbenchItem = async (
  db: Database,
  ownerId: string,
  scope: Scope,
  { id, origin, order }: { id: string; origin?: string; order: ItemOrder }
) => {
  const neighbour = async (towards: ItemOrder) => {
    const rows = await db
      .select({ id: item.id, title: item.title })
      .from(item)
      .where(
        and(
          summaryScope(ownerId, "active", savedBy(scope, origin)),
          follows(
            sql`(SELECT created_at, id FROM item WHERE id = ${id})`,
            towards
          )
        )
      )
      .orderBy(...createdOrder[towards])
      .limit(1);
    return rows.at(0) ?? null;
  };
  return (
    (await neighbour(order)) ??
    (await neighbour(order === "oldest" ? "newest" : "oldest"))
  );
};
