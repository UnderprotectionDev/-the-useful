import { ORPCError } from "@orpc/server";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import { selectSnapshot } from "@/db/json-rows.server";
import { item, itemSearch } from "@/db/schema/items";
import {
  containsEveryTerm,
  containsText,
  searchText,
} from "@/db/schema/search-expressions";
import {
  itemsFiledUnderPath,
  membershipReferenceSnapshot,
  resolveMembershipReferences,
} from "@/features/collections/public.server";
import {
  relationshipInput,
  relationshipRemoval,
  relationshipTargetPage,
  relationshipTargetsInput,
} from "@/features/items/schemas";
import { searchTerms } from "@/lib/search-terms";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  createdOrder,
  itemSummarySnapshot,
  galleryPreviewSnapshot,
  resolveItemSummaries,
  summaryScope,
} from "./item-summary.server";
import {
  deleteRelationship,
  insertRelationship,
} from "./relationship-record.server";

export const addRelationship = ownerProcedure
  .input(relationshipInput)
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    await db.transaction(async (tx) => {
      await insertRelationship(tx, context.owner.id, input);
    });
  });

export const removeRelationship = ownerProcedure
  .input(relationshipInput)
  .output(relationshipRemoval)
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const removed = await db.transaction(
      async (tx) => await deleteRelationship(tx, context.owner.id, input)
    );
    return { removed };
  });

// What Add Relationship searches: Title, Item type and Membership path. The
// stored search document narrows the Items whose Title is then compared.
const matchingTargets = (ownerId: string, query: string) => ({
  title: containsEveryTerm(searchText(item.title), query),
  any: and(
    ...searchTerms(query).map((term) =>
      or(
        and(
          sql`${item.id} IN (SELECT ${itemSearch.itemId} FROM ${itemSearch} WHERE ${containsText(itemSearch.document, term)})`,
          containsText(searchText(item.title), term)
        ),
        sql`${item.itemType} IN (
          SELECT name FROM unnest(enum_range(NULL::item_type)) AS name
          WHERE ${containsText(searchText(sql`name::text`), term)}
        )`,
        sql`${item.id} IN (${itemsFiledUnderPath(ownerId, term)})`
      )
    )
  ),
});

export const relationshipTargets = ownerProcedure
  .input(relationshipTargetsInput)
  .output(relationshipTargetPage)
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    const matches =
      input.query === "" ? undefined : matchingTargets(ownerId, input.query);
    const scope = () =>
      and(
        ne(item.id, input.sourceItemId),
        input.itemType === undefined
          ? undefined
          : eq(item.itemType, input.itemType),
        matches?.any
      );
    const page = itemSummarySnapshot(db, ownerId, {
      scope,
      page: input.page,
      // Title matches lead; Items found only by type or path follow.
      order: [
        ...(matches ? [desc(matches.title)] : []),
        ...createdOrder.newest,
      ],
    });
    const snapshot = await selectSnapshot(
      db,
      {
        entries: page.entries,
        total: sql<number>`(${db.$count(item, summaryScope(ownerId, "active", scope))})::int`,
        gallery: galleryPreviewSnapshot(db, ownerId, page.ids),
        ...membershipReferenceSnapshot(db, ownerId, page.ids),
      },
      page.pageRows
    );
    const { items, hasNext } = resolveItemSummaries(page, snapshot.entries);
    const references = resolveMembershipReferences(
      snapshot.collections,
      snapshot.memberships
    );
    const byId = new Map(
      snapshot.gallery.map((preview) => [preview.id, preview])
    );
    return {
      items: items.map((entry) => ({
        ...entry,
        memberships: references.get(entry.id) ?? [],
        preview: byId.get(entry.id) ?? null,
      })),
      hasNext,
      total: snapshot.total,
    };
  });
