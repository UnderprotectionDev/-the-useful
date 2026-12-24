import { ORPCError } from "@orpc/server";
import { and, count, eq, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows, selectSnapshot } from "@/db/json-rows.server";
import { item } from "@/db/schema/items";
import {
  membershipReferenceSnapshot,
  resolveMembershipReferences,
} from "@/features/collections/public.server";
import {
  allItemPage,
  allItemsInput,
  itemPageSize,
} from "@/features/items/schemas";
import type { AllItemCounts, AllItemsFilter } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  activeItemSummarySnapshot,
  galleryPreviewSnapshot,
  resolveItemSummaries,
} from "./item-summary.server";

// Letter case folds the way Library Search folds it.
const queryScope = (query: string) => {
  const pattern = `%${query.replaceAll(/[\\%_]/gu, String.raw`\$&`)}%`;
  return sql`library_search_text(${item.title}, ${item.description}) LIKE library_search_text(${pattern})`;
};

// "All" and each type list current Items; Deprecated ones are listed apart.
const filterScope = (filter: AllItemsFilter | undefined) => {
  if (filter === "deprecated") {
    return () => eq(item.validity, "deprecated");
  }
  const current = ne(item.validity, "deprecated");
  return filter === undefined
    ? () => current
    : () => and(current, eq(item.itemType, filter)) ?? current;
};

const countFields = {
  itemType: item.itemType,
  deprecated: sql<boolean>`${item.validity} = 'deprecated'`,
  count: count(),
};

const countRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  matching: SQL | undefined
) => {
  const query = db
    .select(countFields)
    .from(item)
    .where(
      and(eq(item.ownerId, ownerId), eq(item.lifecycle, "active"), matching)
    )
    .groupBy(item.itemType, countFields.deprecated);

  return jsonRows(query, countFields);
};

// The date groups the list shows, read in UTC like every other date.
const today = sql`date_trunc('day', now(), 'UTC')`;
const dateFields = {
  key: sql<string>`CASE
    WHEN ${item.createdAt} >= ${today} THEN 'today'
    WHEN ${item.createdAt} >= ${today} - interval '24 hours' THEN 'yesterday'
    ELSE to_char(${item.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM')
  END`,
  count: count(),
};

const dateRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  matching: SQL | undefined
) => {
  const query = db
    .select(dateFields)
    .from(item)
    .where(
      and(eq(item.ownerId, ownerId), eq(item.lifecycle, "active"), matching)
    )
    .groupBy(sql`1`);

  return jsonRows(query, dateFields);
};

const readCounts = (
  rows: ReturnType<typeof countRows>["_"]["type"]
): AllItemCounts => {
  const counts: AllItemCounts = {
    total: 0,
    current: 0,
    deprecated: 0,
    types: {
      Reference: 0,
      Recipe: 0,
      "Reusable Part": 0,
      Principle: 0,
      Note: 0,
    },
  };
  for (const row of rows) {
    counts.total += row.count;
    if (row.deprecated) {
      counts.deprecated += row.count;
    } else {
      counts.current += row.count;
      if (row.itemType !== null) {
        counts.types[row.itemType] += row.count;
      }
    }
  }
  return counts;
};

export const allItems = ownerProcedure
  .input(allItemsInput)
  .output(allItemPage)
  .handler(async ({ context, input }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const scope = filterScope(input.type);
    const matching =
      input.query === undefined ? undefined : queryScope(input.query);
    const page = activeItemSummarySnapshot(
      db,
      ownerId,
      () => and(scope(), matching) ?? scope(),
      input.page,
      itemPageSize,
      input.order
    );
    const snapshot = await selectSnapshot(
      db,
      {
        entries: page.entries,
        counts: countRows(db, ownerId, matching),
        dates: dateRows(db, ownerId, and(scope(), matching)),
        gallery: galleryPreviewSnapshot(db, ownerId, page.ids, true),
        ...membershipReferenceSnapshot(db, ownerId, page.ids),
      },
      page.pageRows
    );
    const references = resolveMembershipReferences(
      snapshot.collections,
      snapshot.memberships
    );
    const result = resolveItemSummaries(page, snapshot.entries);
    return {
      ...result,
      gallery: snapshot.gallery,
      counts: readCounts(snapshot.counts),
      dates: Object.fromEntries(
        snapshot.dates.map((row) => [row.key, row.count])
      ),
      items: result.items.map((entry) => ({
        ...entry,
        memberships: references.get(entry.id) ?? [],
      })),
    };
  });
