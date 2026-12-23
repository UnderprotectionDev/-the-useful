import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows } from "@/db/json-rows.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset, itemSource } from "@/db/schema/items";
import { validatedImageAssetFilter } from "@/features/assets/public.server";
import { itemPageSize } from "@/features/items/schemas";
import type { ItemOrder, PreviewLine } from "@/features/items/schemas";

export const summaryScope = (
  ownerId: string,
  lifecycle: typeof item.$inferSelect.lifecycle,
  scope?: (itemId: SQLWrapper) => SQL | undefined
) =>
  and(
    eq(item.ownerId, ownerId),
    eq(item.lifecycle, lifecycle),
    scope?.(item.id)
  );

// Every order ends with the Item id so pages neither repeat nor skip an Item.
export const createdOrder = {
  newest: [desc(item.createdAt), desc(item.id)],
  oldest: [asc(item.createdAt), asc(item.id)],
} satisfies Record<ItemOrder, SQL[]>;
export const movedOrder = [
  sql`${item.updatedAt} DESC NULLS LAST`,
  desc(item.id),
];

// Only the selected page's lightweight fields and one private image reference
// are returned. The Item owner retains responsibility for Active discovery.
// Correlated with the outer Item row.
export const itemPreviewAssetId = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  itemId: SQLWrapper = item.id
) =>
  sql<string | null>`(${db
    .select({ id: asset.id })
    .from(itemAsset)
    .innerJoin(asset, eq(asset.id, itemAsset.assetId))
    .where(
      and(
        eq(itemAsset.itemId, itemId),
        eq(asset.ownerId, ownerId),
        validatedImageAssetFilter
      )
    )
    .orderBy(asset.id)
    .limit(1)})`;

export const itemSummarySnapshot = (
  db: Pick<DatabaseTransaction, "select" | "$with">,
  ownerId: string,
  {
    lifecycle = "active",
    includeCursor = false,
    scope,
    page,
    pageSize = itemPageSize,
    order,
    name = "item_page",
  }: {
    lifecycle?: typeof item.$inferSelect.lifecycle;
    includeCursor?: boolean;
    scope?: (itemId: SQLWrapper) => SQL | undefined;
    page: number;
    pageSize?: number;
    order: SQL[];
    name?: string;
  }
) => {
  // Previews are looked up after the offset, for the returned rows only.
  const pageRows = db.$with(name).as(
    db
      .select({
        id: item.id,
        title: item.title,
        itemType: item.itemType,
        description: sql<string | null>`left(${item.description}, 500)`.as(
          "summary_description"
        ),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        validity: item.validity,
        origin: item.origin,
        revision: item.revision,
        previousLifecycle: item.previousLifecycle,
        position:
          sql<number>`row_number() OVER (ORDER BY ${sql.join(order, sql`, `)})`.as(
            "position"
          ),
      })
      .from(item)
      .where(summaryScope(ownerId, lifecycle, scope))
      .orderBy(...order)
      .limit(pageSize + 1)
      .offset(page * pageSize)
  );
  const fields = {
    id: pageRows.id,
    title: pageRows.title,
    itemType: pageRows.itemType,
    description: pageRows.description,
    createdAt: pageRows.createdAt,
    updatedAt: pageRows.updatedAt,
    validity: pageRows.validity,
    origin: pageRows.origin,
    revision: pageRows.revision,
    previousLifecycle: pageRows.previousLifecycle,
    previewAssetId: itemPreviewAssetId(db, ownerId, pageRows.id),
    cursorTime: includeCursor
      ? sql<string>`to_char(${pageRows.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
      : sql<null>`null`,
  };
  const entries = jsonRows(
    db.select(fields).from(pageRows).orderBy(asc(pageRows.position)),
    fields
  );
  const ids = sql`${db
    .select({ id: pageRows.id })
    .from(pageRows)
    .where(sql`${pageRows.position} <= ${(page + 1) * pageSize}`)}`;
  return { pageRows, entries, ids, pageSize, includeCursor };
};

export const activeItemSummarySnapshot = (
  db: Parameters<typeof itemSummarySnapshot>[0],
  ownerId: string,
  scope: ((itemId: SQLWrapper) => SQL) | undefined,
  page: number,
  pageSize = itemPageSize,
  order: ItemOrder = "newest",
  name?: string
) =>
  itemSummarySnapshot(db, ownerId, {
    scope,
    page,
    pageSize,
    order: createdOrder[order],
    name,
  });

export const resolveItemSummaries = (
  { pageSize, includeCursor }: ReturnType<typeof itemSummarySnapshot>,
  entries: ReturnType<typeof itemSummarySnapshot>["entries"]["_"]["type"]
) => {
  const last = entries[pageSize - 1];
  return {
    items: entries
      .slice(0, pageSize)
      .map(({ createdAt, updatedAt, cursorTime: _cursorTime, ...entry }) => ({
        ...entry,
        createdAt: new Date(createdAt).toISOString(),
        updatedAt:
          updatedAt === null ? null : new Date(updatedAt).toISOString(),
      })),
    hasNext: entries.length > pageSize,
    ...(includeCursor && {
      nextPosition:
        entries.length > pageSize &&
        last !== undefined &&
        last.cursorTime !== null
          ? { id: last.id, createdAt: last.cursorTime }
          : null,
    }),
  };
};

// The Items an export scope selects, in the order of a Collection page, with
// their Lifecycle and card preview.
export const listExportItemSummaries = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: SQL
) => {
  const entries = await db
    .select({
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      description: sql<string | null>`left(${item.description}, 500)`,
      lifecycle: item.lifecycle,
      previewAssetId: itemPreviewAssetId(db, ownerId),
    })
    .from(item)
    .where(and(eq(item.ownerId, ownerId), inArray(item.id, scope)))
    .orderBy(...createdOrder.newest);
  const gallery = await readGalleryItemPreviews(
    db,
    ownerId,
    entries.map(({ id }) => id)
  );
  const previews = new Map(gallery.map((preview) => [preview.id, preview]));
  return entries.flatMap((entry) => {
    const preview = previews.get(entry.id);
    return preview ? [{ ...entry, preview }] : [];
  });
};

const galleryPreviewRows = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  scope: SQL,
  includeGalleryDetails: boolean
) => {
  const codeBlock = sql`jsonb_path_query_first(${item.content}, '$.doc.content[*] ? (@.type == "codeBlock")')`;
  const firstSource = db
    .select({ url: itemSource.url })
    .from(itemSource)
    .where(and(eq(itemSource.itemId, item.id), isNotNull(itemSource.url)))
    .orderBy(itemSource.id)
    .limit(1);
  const files = db
    .select({ filename: asset.filename })
    .from(itemAsset)
    .innerJoin(asset, eq(asset.id, itemAsset.assetId))
    .where(and(eq(itemAsset.itemId, item.id), eq(asset.ownerId, ownerId)))
    .orderBy(sql`lower(${asset.filename})`, asset.id);
  const relatedItems = sql<string[]>`ARRAY(
    SELECT linked.id FROM item linked WHERE linked.owner_id = ${ownerId}
    AND linked.lifecycle = 'active' AND linked.id IN (
      SELECT target_item_id FROM relationship WHERE source_item_id = ${item.id}
      UNION SELECT source_item_id FROM relationship WHERE target_item_id = ${item.id}
    ) ORDER BY linked.created_at DESC, linked.id
  )`;
  const relatedPreviews = sql<string[]>`ARRAY(
    SELECT preview FROM (
      SELECT ${itemPreviewAssetId(db, ownerId, sql`linked.id`)} AS preview
      FROM unnest(${relatedItems}) WITH ORDINALITY AS linked(id, position)
      ORDER BY linked.position
    ) AS previews WHERE preview IS NOT NULL LIMIT 3
  )`;
  const heading = sql`jsonb_path_query_first(${item.content}, '$.doc.content[*] ? (@.type == "heading")')`;
  const paragraph = sql`jsonb_path_query_first(${item.content}, '$.doc.content[*] ? (@.type == "paragraph")')`;
  // The first lines of Content; each list entry is its own line.
  const opening = sql<PreviewLine[]>`(
    SELECT coalesce(jsonb_agg(line ORDER BY position, entry), '[]') FROM (
      SELECT position, entry, jsonb_build_object(
        'type', CASE block->>'type'
          WHEN 'heading' THEN 'heading' WHEN 'blockquote' THEN 'quote'
          WHEN 'paragraph' THEN 'paragraph' ELSE 'step' END,
        'text', left(library_search_content(jsonb_build_object('doc', child)), 120),
        'done', coalesce(child #>> '{attrs,checked}' = 'true', false)
      ) AS line
      FROM jsonb_array_elements(${item.content} #> '{doc,content}')
        WITH ORDINALITY AS blocks(block, position)
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN block->>'type' IN ('orderedList', 'taskList', 'bulletList')
          THEN block->'content' ELSE jsonb_build_array(block) END
      ) WITH ORDINALITY AS entries(child, entry)
      WHERE position <= 4 AND block->>'type' IN (
        'heading', 'paragraph', 'blockquote', 'orderedList', 'taskList', 'bulletList'
      )
      ORDER BY position, entry LIMIT 4
    ) AS lines WHERE line->>'text' <> ''
  )`;
  const fields = {
    id: item.id,
    opening,
    excerpt: sql<string>`left(coalesce(nullif(${item.description}, ''), ${paragraph} #>> '{content,0,text}', library_search_content(${item.content}), ''), 360)`,
    code: sql<string | null>`left(${codeBlock} #>> '{content,0,text}', 480)`,
    filename: sql<string | null>`${codeBlock} #>> '{attrs,filename}'`,
    language: sql<string | null>`${codeBlock} #>> '{attrs,language}'`,
    heading: sql<string | null>`left(${heading} #>> '{content,0,text}', 100)`,
    files: includeGalleryDetails
      ? sql<string[]>`ARRAY(${files})`
      : sql<string[]>`ARRAY[]::text[]`,
    relatedCount: includeGalleryDetails
      ? sql<number>`CASE WHEN ${item.itemType} = 'Principle' THEN cardinality(${relatedItems}) ELSE 0 END`
      : sql<number>`0`,
    relatedPreviewIds: includeGalleryDetails
      ? sql<
          string[]
        >`CASE WHEN ${item.itemType} = 'Principle' THEN ${relatedPreviews} ELSE ARRAY[]::uuid[] END`
      : sql<string[]>`ARRAY[]::uuid[]`,
    url: sql<string | null>`(${firstSource})`,
  };
  return {
    fields,
    query: db
      .select(fields)
      .from(item)
      .where(and(eq(item.ownerId, ownerId), scope)),
  };
};

export const galleryPreviewSnapshot = (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  ids: SQL,
  includeGalleryDetails = false
) => {
  const { fields, query } = galleryPreviewRows(
    db,
    ownerId,
    sql`${item.id} = ANY(ARRAY(${ids}))`,
    includeGalleryDetails
  );
  return jsonRows(query, fields);
};

export const readGalleryItemPreviews = async (
  db: Pick<DatabaseTransaction, "select">,
  ownerId: string,
  ids: string[]
) => {
  if (ids.length === 0) {
    return [];
  }
  return await galleryPreviewRows(db, ownerId, inArray(item.id, ids), false)
    .query;
};
