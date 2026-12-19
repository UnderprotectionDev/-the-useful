import { ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import {
  asset,
  assetSearchDocument,
  textualAssetFilter,
} from "@/db/schema/assets";
import { collection, collectionSearchDocument } from "@/db/schema/collections";
import {
  item,
  itemAsset,
  itemSearchDocument,
  itemSource,
  sourceSearchDocument,
} from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  searchVector,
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
import { hasItemValueFilters } from "@/features/search/schemas";
import type { WebSearchInput, SearchResult } from "@/features/search/schemas";

const pageSize = 24;

const matches = (document: SQLWrapper, query: string) => {
  const escaped = query
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
  const pattern = `%${escaped}%`;
  return or(
    sql`${searchVector(document)} @@ plainto_tsquery('simple', library_search_text(${query}))`,
    sql`${document} LIKE library_search_text(${pattern})`
  );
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

const matchingItems = (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput
): SQL | undefined => {
  const { query } = input;
  // Each indexed document contributes candidates independently. UNION deduplicates
  // Item identity before the state/scope filters and pagination.
  const ids = tx
    .select({ id: item.id })
    .from(item)
    .where(
      and(eq(item.ownerId, ownerId), matches(itemSearchDocument(item), query))
    )
    .union(
      tx
        .select({ id: itemSource.itemId })
        .from(itemSource)
        .where(matches(sourceSearchDocument(itemSource), query))
    )
    .union(
      tx
        .select({ id: membership.itemId })
        .from(membership)
        .innerJoin(collection, eq(collection.id, membership.collectionId))
        .where(
          and(
            eq(collection.ownerId, ownerId),
            matches(collectionSearchDocument(collection), query)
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
            matches(assetSearchDocument(asset), query)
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

const itemFacets = async (
  tx: DatabaseTransaction,
  conditions: SQL | undefined
) => {
  const rows = await tx
    .select({
      type: item.itemType,
      validity: item.validity,
      lifecycle: item.lifecycle,
      total: count(),
    })
    .from(item)
    .where(conditions)
    .groupBy(item.itemType, item.validity, item.lifecycle);
  const facets: NonNullable<SearchResult["facets"]> = {
    items: 0,
    collections: 0,
    history: 0,
    types: {},
    validity: {},
  };
  for (const { type, validity, lifecycle, total } of rows) {
    facets.items += total;
    facets.validity[validity] = (facets.validity[validity] ?? 0) + total;
    if (type !== null) {
      facets.types[type] = (facets.types[type] ?? 0) + total;
    }
    if (lifecycle === "archived" || validity === "deprecated") {
      facets.history += total;
    }
  }
  return facets;
};

const itemResults = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput
) => {
  const conditions = itemConditions(tx, ownerId, input);
  const facets =
    input.presentation === true ? await itemFacets(tx, conditions) : undefined;
  if (input.resultType === "collections") {
    return { items: [], hasNext: false, facets };
  }
  const entries = await tx
    .select({
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      description: sql<string | null>`left(${item.description}, 500)`,
      createdAt: item.createdAt,
      lifecycle: sql<
        SearchResult["items"][number]["lifecycle"]
      >`${item.lifecycle}`,
      maturity: item.maturity,
      previewText:
        input.presentation === true
          ? sql<
              string | null
            >`left(jsonb_path_query_first(${item.content}, '$.doc.content[*] ? (@.type == "paragraph")') #>> '{content,0,text}', 360)`
          : sql<string | null>`NULL`,
      tags:
        input.presentation === true
          ? item.tags
          : sql<string[]>`ARRAY[]::text[]`,
      validity: item.validity,
      stance: item.stance,
      origin: item.origin,
      summary: sql<string>`left(${storedContentText(item.content)}, 300)`,
      previewAssetId: itemPreviewAssetId(tx, ownerId),
    })
    .from(item)
    .where(
      and(
        conditions,
        input.resultType === undefined
          ? undefined
          : eq(item.itemType, input.resultType)
      )
    )
    .orderBy(
      desc(
        sql`library_search_text(${item.title}) = library_search_text(${input.query})`
      ),
      desc(item.createdAt),
      desc(item.id)
    )
    .limit(pageSize + 1)
    .offset(input.page * pageSize);
  const page = entries.slice(0, pageSize);
  const references = await membershipReferences(
    tx,
    ownerId,
    page.map(({ id }) => id)
  );
  return {
    items: page.map(({ createdAt, ...entry }) => ({
      ...entry,
      createdAt: createdAt.toISOString(),
      summary: entry.summary.trim(),
      memberships: references.get(entry.id) ?? [],
    })),
    hasNext: entries.length > pageSize,
    facets,
  };
};

const collectionStatsRow = z.object({
  id: z.uuid(),
  itemCount: z.int(),
  matchingItems: z.int(),
  previewAssetIds: z.uuid().array(),
});
type CollectionStats = Omit<z.infer<typeof collectionStatsRow>, "id">;

const collectionStats = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: WebSearchInput,
  collectionIds: string[]
): Promise<Map<string, CollectionStats>> => {
  if (input.presentation !== true || collectionIds.length === 0) {
    return new Map();
  }
  const matchConditions = itemConditions(tx, ownerId, input);
  const rows = await tx.execute(sql`
    WITH RECURSIVE branch(id, root_id) AS (
      SELECT id, id FROM collection WHERE owner_id = ${ownerId} AND id IN ${collectionIds}
      UNION SELECT c.id, b.root_id FROM collection c JOIN branch b ON c.parent_id = b.id
      WHERE c.owner_id = ${ownerId}
    ), candidates AS (
      SELECT DISTINCT b.root_id, item.id, item.created_at, (${matchConditions}) AS matched,
        ${itemPreviewAssetId(tx, ownerId)} AS preview
      FROM branch b JOIN membership m ON m.collection_id = b.id
      JOIN item ON item.id = m.item_id AND item.owner_id = ${ownerId} AND item.lifecycle <> 'trashed'
    )
    SELECT c.root_id AS id, count(*)::int AS "itemCount",
      count(*) FILTER (WHERE c.matched)::int AS "matchingItems",
      ARRAY(SELECT p.preview FROM candidates p WHERE p.root_id = c.root_id AND p.preview IS NOT NULL
        GROUP BY p.preview ORDER BY max(p.created_at) DESC, p.preview LIMIT 3) AS "previewAssetIds"
    FROM candidates c GROUP BY c.root_id
  `);
  return new Map(
    collectionStatsRow
      .array()
      .parse(rows)
      .map(({ id, ...row }) => [id, row])
  );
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
    matches(collectionSearchDocument(collection), input.query)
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
  const tree = await tx
    .select({
      id: collection.id,
      name: collection.name,
      parentId: collection.parentId,
    })
    .from(collection)
    .where(eq(collection.ownerId, ownerId));
  const page = entries.slice(0, pageSize);
  const stats = await collectionStats(
    tx,
    ownerId,
    input,
    page.map(({ id }) => id)
  );
  return {
    collections: page.map((entry) => ({
      collectionId: entry.id,
      name: entry.name,
      description: entry.description,
      path: collectionPath(tree, entry),
      ...(input.presentation === true &&
        (stats.get(entry.id) ?? {
          itemCount: 0,
          matchingItems: 0,
          previewAssetIds: [],
        })),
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
      const items = await itemResults(tx, ownerId, input);
      const collections = await collectionResults(tx, ownerId, input);
      return {
        items: items.items,
        collections: collections.collections,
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
