import { ORPCError } from "@orpc/server";
import { and, asc, count, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { asset, textualAssetFilter } from "@/db/schema/assets";
import { collection } from "@/db/schema/collections";
import { item, itemAsset, itemSearch, itemSource } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  containsText,
  storedContentText,
} from "@/db/schema/search-expressions";
import {
  collectionPath,
  descendants,
  membershipReferences,
  requireCollection,
} from "@/features/collections/public.server";
import {
  itemPreviewAssetId,
  readGalleryItemPreviews,
} from "@/features/items/public.server";
import { hasItemValueFilters, searchResult } from "@/features/search/schemas";
import type { WebSearchInput, SearchResult } from "@/features/search/schemas";

const pageSize = 24;

const matches = (document: SQLWrapper, vector: SQLWrapper, query: string) =>
  or(
    sql`${vector} @@ plainto_tsquery('simple', library_search_text(${query}))`,
    containsText(document, query)
  );

const scopeIds = (ownerId: string, input: WebSearchInput): SQL | undefined => {
  if (input.collectionId !== undefined && input.directOnly) {
    return sql`SELECT id FROM collection WHERE id = ${input.collectionId} AND owner_id = ${ownerId}`;
  }
  return input.collectionId === undefined
    ? undefined
    : sql`${descendants(ownerId, input.collectionId)} SELECT id FROM descendants`;
};

const originFilter = (origin: WebSearchInput["origin"]) => {
  if (origin === "agent" || origin === "ai") {
    return sql`${item.origin} LIKE ${`${origin}:%`}`;
  }
  return origin === undefined ? undefined : eq(item.origin, origin);
};

const matchingItems = (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput
): SQL | undefined => {
  const { query } = input;
  // Each indexed document contributes candidates independently. UNION deduplicates
  // Item identity before the state/scope filters and pagination.
  const ids = tx
    .select({ id: itemSearch.itemId })
    .from(itemSearch)
    .where(matches(itemSearch.document, itemSearch.vector, query))
    .union(
      tx
        .select({ id: itemSource.itemId })
        .from(itemSource)
        .where(matches(itemSource.searchText, itemSource.searchVector, query))
    )
    .union(
      tx
        .select({ id: membership.itemId })
        .from(membership)
        .innerJoin(collection, eq(collection.id, membership.collectionId))
        .where(
          and(
            eq(collection.ownerId, ownerId),
            matches(collection.searchText, collection.searchVector, query)
          )
        )
    )
    .union(
      tx
        .select({ id: itemAsset.itemId })
        .from(itemAsset)
        .innerJoin(asset, eq(asset.id, itemAsset.assetId))
        .where(
          and(
            eq(asset.ownerId, ownerId),
            textualAssetFilter(asset),
            matches(asset.searchText, asset.searchVector, query)
          )
        )
    );
  return inArray(item.id, ids);
};

const itemConditions = (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput
) => {
  const scope = scopeIds(ownerId, input);
  const filters = input.collectionFilter;
  const types = input.itemTypes;
  return and(
    eq(item.ownerId, ownerId),
    inArray(
      item.lifecycle,
      input.includeArchived ? ["active", "archived"] : ["active"]
    ),
    input.lifecycle === undefined
      ? undefined
      : eq(item.lifecycle, input.lifecycle),
    input.includeDeprecated ? undefined : ne(item.validity, "deprecated"),
    input.itemType === undefined
      ? undefined
      : eq(item.itemType, input.itemType),
    types !== undefined && types.length > 0
      ? inArray(item.itemType, types)
      : undefined,
    originFilter(input.origin),
    input.maturity === undefined
      ? undefined
      : eq(item.maturity, input.maturity),
    input.validity === undefined
      ? undefined
      : eq(item.validity, input.validity),
    input.stance === undefined ? undefined : eq(item.stance, input.stance),
    scope === undefined
      ? undefined
      : inArray(
          item.id,
          tx
            .select({ id: membership.itemId })
            .from(membership)
            .where(sql`${membership.collectionId} IN (${scope})`)
        ),
    (filters?.length ?? 0) > 0
      ? sql`${item.id} IN (
          WITH RECURSIVE branches(id) AS (
            SELECT id FROM collection WHERE owner_id = ${ownerId} AND id IN ${filters}
            UNION SELECT c.id FROM collection c JOIN branches b ON c.parent_id = b.id
            WHERE c.owner_id = ${ownerId}
          ) SELECT m.item_id FROM membership m JOIN branches b ON m.collection_id = b.id
        )`
      : undefined,
    input.query === "" ? undefined : matchingItems(tx, ownerId, input)
  );
};

const facetRow = searchResult.shape.items.element
  .pick({ itemType: true, validity: true, lifecycle: true })
  .extend({ total: z.int() });

const itemFacets = (rows: z.infer<typeof facetRow>[]) => {
  const facets: NonNullable<SearchResult["facets"]> = {
    items: 0,
    collections: 0,
    history: 0,
    types: {},
    validity: {},
  };
  for (const { itemType, validity, lifecycle, total } of rows) {
    facets.items += total;
    facets.validity[validity] = (facets.validity[validity] ?? 0) + total;
    if (itemType !== null) {
      facets.types[itemType] = (facets.types[itemType] ?? 0) + total;
    }
    if (lifecycle === "archived" || validity === "deprecated") {
      facets.history += total;
    }
  }
  return facets;
};

const itemResultRow = searchResult.shape.items.element
  .omit({ memberships: true })
  .extend({ createdAt: z.coerce.date() });

const collectionStatsRow = z.object({
  id: z.uuid(),
  itemCount: z.int(),
  matchingItems: z.int(),
  previewAssetIds: z.uuid().array(),
});

const collectionStats = (
  tx: DatabaseTransaction,
  ownerId: string,
  collectionIds: string[]
) => sql`
    WITH RECURSIVE branch(id, root_id) AS (
      SELECT id, id FROM collection WHERE owner_id = ${ownerId} AND id IN ${collectionIds}
      UNION SELECT c.id, b.root_id FROM collection c JOIN branch b ON c.parent_id = b.id
      WHERE c.owner_id = ${ownerId}
    ), members AS (
      SELECT DISTINCT b.root_id, m.item_id
      FROM branch b JOIN membership m ON m.collection_id = b.id
    ), candidates AS MATERIALIZED (
      SELECT m.root_id, item.created_at, matched.id IS NOT NULL AS matched,
        ${itemPreviewAssetId(tx, ownerId)} AS preview
      FROM members m
      JOIN item ON item.id = m.item_id AND item.owner_id = ${ownerId} AND item.lifecycle <> 'trashed'
      LEFT JOIN matched_items matched ON matched.id = m.item_id
    )
    SELECT c.root_id AS id, count(*)::int AS "itemCount",
      count(*) FILTER (WHERE c.matched)::int AS "matchingItems",
      ARRAY(SELECT p.preview FROM candidates p WHERE p.root_id = c.root_id AND p.preview IS NOT NULL
        GROUP BY p.preview ORDER BY max(p.created_at) DESC, p.preview LIMIT 3) AS "previewAssetIds"
    FROM candidates c GROUP BY c.root_id
  `;

const itemPage = (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput
) => sql`
    WITH page AS MATERIALIZED (
      SELECT id, exact_title, created_at
      FROM matched_items
      ${input.resultType === undefined ? sql.empty() : sql`WHERE item_type = ${input.resultType}`}
      ORDER BY exact_title DESC, created_at DESC, id DESC
      LIMIT ${pageSize + 1} OFFSET ${input.page * pageSize}
    )
    SELECT item.id, item.title, item.item_type AS "itemType",
      left(item.description, 500) AS description, item.created_at AS "createdAt",
      item.lifecycle, item.maturity, item.validity, item.stance, item.origin,
      ${
        input.presentation === true
          ? sql`left(jsonb_path_query_first(item.content, '$.doc.content[*] ? (@.type == "paragraph")') #>> '{content,0,text}', 360)`
          : sql`NULL`
      } AS "previewText",
      ${input.presentation === true ? item.tags : sql`ARRAY[]::text[]`} AS tags,
      left(${storedContentText(item.content)}, 300) AS summary,
      ${itemPreviewAssetId(tx, ownerId)} AS "previewAssetId"
    FROM page JOIN item ON item.id = page.id
    ORDER BY page.exact_title DESC, page.created_at DESC, page.id DESC
  `;

const jsonRows = (query: SQL) =>
  sql`(SELECT coalesce(jsonb_agg(rows), '[]'::jsonb) FROM (${query}) rows)`;

const itemResults = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput,
  collectionIds: string[]
) => {
  const conditions = itemConditions(tx, ownerId, input);
  const presentation = input.presentation === true;
  // This statement shares the filtered Item identities across page, facets and
  // Collection counts without sending the full match set through the driver.
  const [result] = await tx.execute(sql`
    WITH matched_items AS MATERIALIZED (
      SELECT id, item_type, validity, lifecycle
        ${
          input.resultType === "collections"
            ? sql.empty()
            : sql`, created_at,
          library_search_text(title) = library_search_text(${input.query}) AS exact_title`
        }
      FROM item WHERE ${conditions}
    )
    SELECT
      ${input.resultType === "collections" ? sql`'[]'::jsonb` : jsonRows(itemPage(tx, ownerId, input))} AS entries,
      ${
        presentation
          ? jsonRows(sql`SELECT item_type AS "itemType", validity, lifecycle, count(*)::int AS total
            FROM matched_items GROUP BY item_type, validity, lifecycle`)
          : sql`'[]'::jsonb`
      } AS facets,
      ${
        presentation && collectionIds.length > 0
          ? jsonRows(collectionStats(tx, ownerId, collectionIds))
          : sql`'[]'::jsonb`
      } AS stats
  `);
  const entries = itemResultRow.array().parse(result?.entries);
  const page = entries.slice(0, pageSize);
  const references =
    page.length === 0
      ? undefined
      : await membershipReferences(
          tx,
          ownerId,
          page.map(({ id }) => id)
        );
  return {
    items: page.map(({ createdAt, ...entry }) => ({
      ...entry,
      createdAt: createdAt.toISOString(),
      summary: entry.summary.trim(),
      memberships: references?.get(entry.id) ?? [],
    })),
    hasNext: entries.length > pageSize,
    facets: presentation
      ? itemFacets(facetRow.array().parse(result?.facets))
      : undefined,
    stats: new Map(
      collectionStatsRow
        .array()
        .parse(result?.stats)
        .map(({ id, ...row }) => [id, row])
    ),
  };
};

const collectionResults = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput
) => {
  // Item-only filters do not produce unrelated Collection hits.
  if (!input.query || hasItemValueFilters(input)) {
    return { collections: [], hasNext: false, total: 0 };
  }
  const scope = scopeIds(ownerId, input);
  const subtreeScope =
    scope === undefined ? undefined : sql`${collection.id} IN (${scope})`;
  const collectionScope =
    input.directOnly && input.collectionId !== undefined
      ? or(
          eq(collection.id, input.collectionId),
          eq(collection.parentId, input.collectionId)
        )
      : subtreeScope;
  const conditions = and(
    eq(collection.ownerId, ownerId),
    collectionScope,
    matches(collection.searchText, collection.searchVector, input.query)
  );
  const [{ total } = { total: 0 }] =
    input.presentation === true
      ? await tx.select({ total: count() }).from(collection).where(conditions)
      : [];
  if (input.resultType !== undefined && input.resultType !== "collections") {
    return { collections: [], hasNext: false, total };
  }
  const entries = await tx
    .select({
      id: collection.id,
      name: collection.name,
      description: sql<string>`left(${collection.description}, 500)`,
      parentId: collection.parentId,
    })
    .from(collection)
    .where(conditions)
    .orderBy(asc(collection.name), asc(collection.id))
    .limit(pageSize + 1)
    .offset(input.page * pageSize);
  if (entries.length === 0) {
    return { collections: [], hasNext: false, total };
  }
  const tree = await tx
    .select({
      id: collection.id,
      name: collection.name,
      parentId: collection.parentId,
    })
    .from(collection)
    .where(eq(collection.ownerId, ownerId));
  const page = entries.slice(0, pageSize);
  return {
    collections: page.map((entry) => ({
      collectionId: entry.id,
      name: entry.name,
      description: entry.description,
      path: collectionPath(tree, entry),
    })),
    hasNext: entries.length > pageSize,
    total,
  };
};

// Include named Origins, not only the User/Agent/AI grouping. History
// can reuse this filter list; Trashed records are never discovery candidates.
export const listSearchOrigins = async (ownerId: string) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  const rows = await db
    .selectDistinct({ origin: item.origin })
    .from(item)
    .where(and(eq(item.ownerId, ownerId), ne(item.lifecycle, "trashed")))
    .orderBy(asc(item.origin));
  return rows.map(({ origin }) => origin);
};

// Transport-independent owner-scoped operation. The caller authorizes ownerId.
export const searchLibrary = async (
  ownerId: string,
  input: WebSearchInput
): Promise<SearchResult> => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db.transaction(
    async (tx) => {
      if (input.collectionId !== undefined) {
        await requireCollection({ tx, ownerId }, input.collectionId);
      }
      const collections = await collectionResults(tx, ownerId, input);
      const items = await itemResults(
        tx,
        ownerId,
        input,
        collections.collections.map(({ collectionId }) => collectionId)
      );
      return {
        items: items.items,
        collections: collections.collections.map((entry) => ({
          ...entry,
          ...(input.presentation === true &&
            (items.stats.get(entry.collectionId) ?? {
              itemCount: 0,
              matchingItems: 0,
              previewAssetIds: [],
            })),
        })),
        hasNext: items.hasNext || collections.hasNext,
        ...(items.facets && {
          facets: { ...items.facets, collections: collections.total },
          gallery: await readGalleryItemPreviews(
            tx,
            ownerId,
            items.items.map(({ id }) => id)
          ),
        }),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
};
