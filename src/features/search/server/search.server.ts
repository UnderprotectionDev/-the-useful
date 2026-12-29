import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows, selectSnapshot } from "@/db/json-rows.server";
import { asset, textualAssetFilter } from "@/db/schema/assets";
import { collection } from "@/db/schema/collections";
import { item, itemAsset, itemSearch, itemSource } from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  containsEveryTerm,
  containsText,
  searchText,
  storedContentText,
} from "@/db/schema/search-expressions";
import {
  collectionPath,
  descendants,
  membershipReferenceSnapshot,
  resolveMembershipReferences,
} from "@/features/collections/public.server";
import {
  itemPreviewAssetId,
  galleryPreviewSnapshot,
  listItemSuccessors,
} from "@/features/items/public.server";
import { galleryItemPreview } from "@/features/items/schemas";
import {
  hasItemValueFilters,
  listedSuccessors,
  searchResult,
} from "@/features/search/schemas";
import type { WebSearchInput, SearchResult } from "@/features/search/schemas";
import { searchTerms } from "@/lib/search-terms";

const pageSize = 24;

const matches = (document: SQLWrapper, vector: SQLWrapper, term: string) =>
  or(
    sql`${vector} @@ plainto_tsquery('simple', library_search_text(${term}))`,
    containsText(document, term)
  );

// Best match first: the title itself, a title that starts with the query, one
// that holds it, one that holds all of its words, then a Tag or description.
// Matches elsewhere, such as in Content or a Collection name, come last.
const itemRank = (query: string) => {
  const title = searchText(item.title);
  const text = sql`library_search_text(${query})`;
  return query === ""
    ? sql`0`
    : sql`CASE
        WHEN ${title} = ${text} THEN 0
        WHEN starts_with(${title}, ${text}) THEN 1
        WHEN ${containsText(title, query)} THEN 2
        WHEN ${containsEveryTerm(title, query)} THEN 3
        WHEN ${containsEveryTerm(sql`library_search_text(${item.title}, library_search_tags(${item.tags}), left(${item.description}, 500))`, query)} THEN 4
        ELSE 5
      END`;
};
const collectionRank = (query: string) => {
  const name = searchText(collection.name);
  const text = sql`library_search_text(${query})`;
  return sql<number>`CASE
      WHEN ${name} = ${text} THEN 0
      WHEN starts_with(${name}, ${text}) THEN 1
      WHEN ${containsText(name, query)} THEN 2
      ELSE 3
    END`;
};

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

const itemsWithTerm = (
  tx: Pick<DatabaseTransaction, "select" | "execute">,
  ownerId: string,
  query: string
): SQL => {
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
  tx: Pick<DatabaseTransaction, "select" | "execute">,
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
    // Every word has to match, but not all in the same field.
    ...searchTerms(input.query).map((term) => itemsWithTerm(tx, ownerId, term))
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
  .omit({ memberships: true, supersededBy: true, supersededByCount: true })
  .extend({ createdAt: z.coerce.date() });

const collectionStatsRow = z.object({
  id: z.uuid(),
  itemCount: z.int(),
  matchingItems: z.int(),
  previewAssetIds: z.uuid().array(),
});

const collectionStats = (
  tx: Pick<DatabaseTransaction, "select" | "execute">,
  ownerId: string,
  collectionIds: SQL
) => sql`
    WITH RECURSIVE branch(id, root_id) AS (
      SELECT id, id FROM collection WHERE owner_id = ${ownerId} AND id = ANY(ARRAY(${collectionIds}))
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

const itemPage = (input: WebSearchInput) =>
  input.resultType === "collections"
    ? sql`SELECT id, 0 AS match_rank, NULL::timestamptz AS created_at
          FROM matched_items WHERE false`
    : sql`
    SELECT id, match_rank, created_at
    FROM matched_items
    ${input.resultType === undefined ? sql.empty() : sql`WHERE item_type = ${input.resultType}`}
    ORDER BY match_rank, created_at DESC, id DESC
    LIMIT ${pageSize + 1} OFFSET ${input.page * pageSize}
  `;

const itemPageRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  input: WebSearchInput
) => sql`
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
      ${itemPreviewAssetId(db, ownerId)} AS "previewAssetId"
    FROM item_page JOIN item ON item.id = item_page.id
    ORDER BY item_page.match_rank, item_page.created_at DESC, item_page.id DESC
  `;

const collectionConditions = (ownerId: string, input: WebSearchInput) => {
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
  const terms = searchTerms(input.query);
  return and(
    eq(collection.ownerId, ownerId),
    collectionScope,
    or(
      and(
        ...terms.map((term) =>
          matches(collection.searchText, collection.searchVector, term)
        )
      ),
      // "design forms" names a Collection by its path: one word is its own,
      // the others can come from the Collections above it.
      terms.length > 1
        ? and(
            or(
              ...terms.map((term) => containsText(collection.searchText, term))
            ),
            sql`${collection.id} IN (
              WITH RECURSIVE paths(id, document) AS (
                SELECT id, search_text FROM collection
                WHERE owner_id = ${ownerId} AND parent_id IS NULL
                UNION ALL
                SELECT child.id, paths.document || ' ' || child.search_text
                FROM collection child JOIN paths ON child.parent_id = paths.id
                WHERE child.owner_id = ${ownerId}
              ) SELECT id FROM paths WHERE ${containsEveryTerm(sql`paths.document`, input.query)}
            )`
          )
        : undefined
    )
  );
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
  const presentation = input.presentation === true;
  const showItems = input.resultType !== "collections";
  // Item-only filters do not produce unrelated Collection hits.
  const matchCollections = input.query !== "" && !hasItemValueFilters(input);
  const showCollections =
    matchCollections &&
    (input.resultType === undefined || input.resultType === "collections");
  const scopeExists =
    input.collectionId === undefined
      ? undefined
      : sql<boolean>`EXISTS (${db
          .select({ id: collection.id })
          .from(collection)
          .where(
            and(
              eq(collection.ownerId, ownerId),
              eq(collection.id, input.collectionId)
            )
          )})`;
  const collectionFields = {
    id: collection.id,
    name: collection.name,
    description: collection.description,
    parentId: collection.parentId,
  };
  const matchedCollections = db.$with("matched_collections").as(
    db
      .select({
        ...collectionFields,
        matchRank: collectionRank(input.query).as("match_rank"),
      })
      .from(collection)
      .where(
        matchCollections
          ? and(scopeExists, collectionConditions(ownerId, input))
          : sql`false`
      )
  );
  const collectionPage = db.$with("collection_page").as(
    db
      .select({
        id: matchedCollections.id,
        name: matchedCollections.name,
        description:
          sql<string>`left(${matchedCollections.description}, 500)`.as(
            "description"
          ),
        parentId: matchedCollections.parentId,
        matchRank: matchedCollections.matchRank,
      })
      .from(matchedCollections)
      .where(showCollections ? undefined : sql`false`)
      .orderBy(
        asc(matchedCollections.matchRank),
        asc(matchedCollections.name),
        asc(matchedCollections.id)
      )
      .limit(pageSize + 1)
      .offset(input.page * pageSize)
  );
  const matchedItems = db.$with("matched_items", {}).as(sql`
    SELECT id, item_type, validity, lifecycle
      ${
        showItems
          ? sql`, created_at,
          ${itemRank(input.query)} AS match_rank`
          : sql.empty()
      }
    FROM item WHERE ${and(scopeExists, itemConditions(db, ownerId, input))}
  `);
  const page = db.$with("item_page", {}).as(itemPage(input));
  const itemIds = sql`
    SELECT id FROM item_page ORDER BY match_rank, created_at DESC, id DESC
    LIMIT ${pageSize}
  `;
  const collectionIds = sql`
    SELECT id FROM collection_page ORDER BY match_rank, name, id LIMIT ${pageSize}
  `;
  const snapshot = await selectSnapshot(
    db,
    {
      scopeExists: scopeExists ?? sql<boolean>`true`,
      entries: showItems
        ? jsonRows(itemPageRows(db, ownerId, input))
        : sql`'[]'::json`,
      collectionEntries: jsonRows(
        db
          .select({
            id: collectionPage.id,
            name: collectionPage.name,
            description: collectionPage.description,
            parentId: collectionPage.parentId,
          })
          .from(collectionPage)
          .orderBy(
            asc(collectionPage.matchRank),
            asc(collectionPage.name),
            asc(collectionPage.id)
          ),
        collectionFields
      ),
      collectionTotal: presentation
        ? sql<number>`(SELECT count(*)::int FROM matched_collections)`
        : sql<number>`0`,
      facets: presentation
        ? jsonRows(sql`SELECT item_type AS "itemType", validity, lifecycle, count(*)::int AS total
        FROM matched_items GROUP BY item_type, validity, lifecycle`)
        : sql`'[]'::json`,
      stats:
        presentation && showCollections
          ? sql`CASE WHEN EXISTS (SELECT 1 FROM collection_page) THEN ${jsonRows(collectionStats(db, ownerId, collectionIds))} ELSE '[]'::json END`
          : sql`'[]'::json`,
      gallery:
        presentation && showItems
          ? galleryPreviewSnapshot(db, ownerId, itemIds)
          : sql`'[]'::json`,
      ...membershipReferenceSnapshot(
        db,
        ownerId,
        itemIds,
        sql`EXISTS (SELECT 1 FROM item_page) OR EXISTS (SELECT 1 FROM collection_page)`
      ),
    },
    matchedItems,
    page,
    matchedCollections,
    collectionPage
  );
  if (!snapshot.scopeExists) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }

  const entries = itemResultRow.array().parse(snapshot.entries);
  const items = entries.slice(0, pageSize);
  const successors = await listItemSuccessors(
    ownerId,
    items.map(({ id }) => id)
  );
  const references = resolveMembershipReferences(
    snapshot.collections,
    snapshot.memberships
  );
  const stats = new Map(
    collectionStatsRow
      .array()
      .parse(snapshot.stats)
      .map(({ id, ...row }) => [id, row])
  );
  return {
    items: items.map(({ createdAt, ...entry }) => {
      const supersededBy = successors.get(entry.id) ?? [];
      return {
        ...entry,
        createdAt: createdAt.toISOString(),
        summary: entry.summary.trim(),
        memberships: references.get(entry.id) ?? [],
        supersededBy: supersededBy.slice(0, listedSuccessors),
        supersededByCount: supersededBy.length,
      };
    }),
    collections: snapshot.collectionEntries.slice(0, pageSize).map((entry) => ({
      collectionId: entry.id,
      name: entry.name,
      description: entry.description,
      path: collectionPath(snapshot.collections, entry),
      ...(presentation &&
        (stats.get(entry.id) ?? {
          itemCount: 0,
          matchingItems: 0,
          previewAssetIds: [],
        })),
    })),
    hasNext:
      entries.length > pageSize || snapshot.collectionEntries.length > pageSize,
    ...(presentation && {
      facets: {
        ...itemFacets(facetRow.array().parse(snapshot.facets)),
        collections: snapshot.collectionTotal,
      },
      gallery: galleryItemPreview.array().parse(snapshot.gallery),
    }),
  };
};
