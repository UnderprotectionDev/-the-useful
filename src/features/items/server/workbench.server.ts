import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows, selectSnapshot } from "@/db/json-rows.server";
import { item } from "@/db/schema/items";
import {
  membershipReferenceSnapshot,
  resolveMembershipReferences,
} from "@/features/collections/public.server";
import { originName } from "@/features/items/schemas";
import type {
  ItemOrder,
  WorkbenchCounts,
  WorkbenchInput,
} from "@/features/items/schemas";

import {
  createdOrder,
  galleryPreviewSnapshot,
  itemSummarySnapshot,
  resolveItemSummaries,
  summaryScope,
} from "./item-summary.server";

// Active Items in `scope` for the list-and-preview workbench shared by the
// Inbox and Unreviewed agent items.
type Database = Pick<DatabaseTransaction, "select" | "$with" | "with">;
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

const workbenchSnapshot = (
  db: Database,
  ownerId: string,
  options: Parameters<typeof itemSummarySnapshot>[2],
  includeMemberships: boolean
) => {
  const page = itemSummarySnapshot(db, ownerId, options);
  return {
    page,
    fields: {
      entries: page.entries,
      gallery: galleryPreviewSnapshot(db, ownerId, page.ids, true),
      ...(includeMemberships &&
        membershipReferenceSnapshot(db, ownerId, page.ids)),
    },
  };
};

const resolveWorkbench = (
  page: ReturnType<typeof itemSummarySnapshot>,
  snapshot: {
    [K in keyof ReturnType<typeof workbenchSnapshot>["fields"]]: NonNullable<
      ReturnType<typeof workbenchSnapshot>["fields"][K]
    >["_"]["type"];
  }
) => {
  const { items, nextPosition } = resolveItemSummaries(page, snapshot.entries);
  const memberships = resolveMembershipReferences(
    snapshot.collections ?? [],
    snapshot.memberships ?? []
  );
  const previews = new Map(
    snapshot.gallery.map((preview) => [preview.id, preview])
  );
  return {
    items: items.flatMap((entry) => {
      const preview = previews.get(entry.id);
      return preview
        ? [{ ...entry, preview, memberships: memberships.get(entry.id) ?? [] }]
        : [];
    }),
    next: nextPosition ?? null,
  };
};

const follows = (from: SQL, order: ItemOrder) => {
  const position = sql`(${item.createdAt}, ${item.id})`;
  return order === "oldest"
    ? sql`${position} > ${from}`
    : sql`${position} < ${from}`;
};

const countFields = { origin: item.origin, count: count() };

const countRows = (db: Database, ownerId: string, scope: Scope) =>
  jsonRows(
    db
      .select(countFields)
      .from(item)
      .where(summaryScope(ownerId, "active", scope))
      .groupBy(item.origin),
    countFields
  );

const readCounts = (
  rows: ReturnType<typeof countRows>["_"]["type"]
): WorkbenchCounts => {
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
  { after, origin, order }: WorkbenchInput,
  includeMemberships = false
) => {
  const { page, fields } = workbenchSnapshot(
    db,
    ownerId,
    {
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
      includeCursor: true,
      order: createdOrder[order],
    },
    includeMemberships
  );
  const snapshot = await selectSnapshot(
    db,
    {
      ...fields,
      counts: countRows(db, ownerId, scope),
    },
    page.pageRows
  );
  return {
    ...resolveWorkbench(page, snapshot),
    counts: readCounts(snapshot.counts),
  };
};

// One Item of the list by identity, for a link to an Item no loaded page holds.
export const readWorkbenchItem = async (
  db: Database,
  ownerId: string,
  scope: Scope,
  { id, origin }: { id: string; origin?: string },
  includeMemberships = false
) => {
  const { page, fields } = workbenchSnapshot(
    db,
    ownerId,
    {
      scope: (itemId) => and(savedBy(scope, origin)(itemId), eq(itemId, id)),
      page: 0,
      pageSize: 1,
      order: createdOrder.newest,
    },
    includeMemberships
  );
  const snapshot = await selectSnapshot(db, fields, page.pageRows);
  return resolveWorkbench(page, snapshot).items.at(0) ?? null;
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
