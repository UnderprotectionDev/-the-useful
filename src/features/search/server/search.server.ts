import { ORPCError } from "@orpc/server";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { collection } from "@/db/schema/collections";
import {
  item,
  itemAsset,
  itemSearchDocument,
  itemSource,
  sourceSearchDocument,
} from "@/db/schema/items";
import { membership } from "@/db/schema/memberships";
import {
  searchText,
  searchVector,
  storedContentText,
} from "@/db/schema/search-expressions";
import { validatedImageAssetFilter } from "@/features/assets/public.server";
import {
  collectionPath,
  descendants,
  membershipReferences,
} from "@/features/collections/public.server";
import { hasItemFilters } from "@/features/search/schemas";
import type { SearchInput, SearchResult } from "@/features/search/schemas";

const pageSize = 24;
const collectionDocument = searchText(collection.name, collection.description);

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

const scopeIds = (ownerId: string, input: SearchInput): SQL | undefined => {
  if (input.collectionId !== undefined && input.directOnly) {
    return sql`SELECT id FROM collection WHERE id = ${input.collectionId} AND owner_id = ${ownerId}`;
  }
  return input.collectionId === undefined
    ? undefined
    : sql`${descendants(ownerId, input.collectionId)} SELECT id FROM descendants`;
};

const originFilter = (origin: SearchInput["origin"]) => {
  if (origin === "agent" || origin === "ai") {
    return sql`${item.origin} LIKE ${`${origin}:%`}`;
  }
  return origin === undefined ? undefined : eq(item.origin, origin);
};

const matchingItems = (
  tx: DatabaseTransaction,
  ownerId: string,
  input: SearchInput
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
            matches(collectionDocument, query)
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
            isNotNull(asset.encoding),
            matches(searchText(asset.filename), query)
          )
        )
    );
  return inArray(item.id, ids);
};

const itemResults = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: SearchInput
) => {
  const scope = scopeIds(ownerId, input);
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
      validity: item.validity,
      stance: item.stance,
      origin: item.origin,
      summary: sql<string>`left(${storedContentText(item.content)}, 300)`,
      previewAssetId: sql<string | null>`(${tx
        .select({ id: asset.id })
        .from(itemAsset)
        .innerJoin(asset, eq(asset.id, itemAsset.assetId))
        .where(
          and(
            eq(itemAsset.itemId, item.id),
            eq(asset.ownerId, ownerId),
            validatedImageAssetFilter
          )
        )
        .orderBy(asset.id)
        .limit(1)})`,
    })
    .from(item)
    .where(
      and(
        eq(item.ownerId, ownerId),
        inArray(
          item.lifecycle,
          input.includeArchived ? ["active", "archived"] : ["active"]
        ),
        input.includeDeprecated ? undefined : ne(item.validity, "deprecated"),
        input.itemType === undefined
          ? undefined
          : eq(item.itemType, input.itemType),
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
        input.query === "" ? undefined : matchingItems(tx, ownerId, input)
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
  };
};

const collectionResults = async (
  tx: DatabaseTransaction,
  ownerId: string,
  input: SearchInput
) => {
  // Item-only filters do not produce unrelated Collection hits.
  if (!input.query || hasItemFilters(input)) {
    return { collections: [], hasNext: false };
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
  const entries = await tx
    .select({
      id: collection.id,
      name: collection.name,
      description: sql<string>`left(${collection.description}, 500)`,
      parentId: collection.parentId,
    })
    .from(collection)
    .where(
      and(
        eq(collection.ownerId, ownerId),
        collectionScope,
        matches(collectionDocument, input.query)
      )
    )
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
  return {
    collections: entries.slice(0, pageSize).map((entry) => ({
      collectionId: entry.id,
      name: entry.name,
      description: entry.description,
      path: collectionPath(tree, entry),
    })),
    hasNext: entries.length > pageSize,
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
  input: SearchInput
): Promise<SearchResult> => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db.transaction(
    async (tx) => {
      if (input.collectionId !== undefined) {
        const [found] = await tx
          .select({ id: collection.id })
          .from(collection)
          .where(
            and(
              eq(collection.ownerId, ownerId),
              eq(collection.id, input.collectionId)
            )
          );
        if (!found) {
          throw new ORPCError("NOT_FOUND", {
            message: "Collection not found.",
          });
        }
      }
      const items = await itemResults(tx, ownerId, input);
      const collections = await collectionResults(tx, ownerId, input);
      return {
        items: items.items,
        collections: collections.collections,
        hasNext: items.hasNext || collections.hasNext,
      };
    },
    { isolationLevel: "repeatable read" }
  );
};
