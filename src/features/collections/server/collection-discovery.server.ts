import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { collectionLineage } from "@/features/collections/hierarchy";
import { collectionSummary } from "@/features/collections/schemas";

import { browseCollectionItems } from "./collection-browse.server";
import {
  collectionDatabase,
  collectionFields,
  collectionParentFilter,
  guidanceFields,
} from "./collection-lookup.server";

const pageSize = 24;

const readPath = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string
) => {
  const rows = await tx.execute(sql`
    WITH RECURSIVE ancestors AS (
      SELECT id, name, parent_id FROM collection
      WHERE owner_id = ${ownerId} AND id = ${id}
      UNION
      SELECT parent.id, parent.name, parent.parent_id FROM collection parent
      JOIN ancestors ON ancestors.parent_id = parent.id
      WHERE parent.owner_id = ${ownerId}
    )
    SELECT id, name, parent_id AS "parentId" FROM ancestors
  `);
  const ancestors = collectionSummary.array().parse(rows);
  const entry = ancestors.find((row) => row.id === id.toLowerCase());
  if (!entry) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  return collectionLineage(ancestors, entry).map(({ name }) => name);
};

const directChildren = async (
  tx: DatabaseTransaction,
  ownerId: string,
  parentId: string | null,
  parentPath: string[],
  page: number
) => {
  const rows = await tx
    .select({
      ...collectionFields,
      description: sql<string>`left(${collection.description}, 500)`,
    })
    .from(collection)
    .where(
      and(eq(collection.ownerId, ownerId), collectionParentFilter(parentId))
    )
    .orderBy(collection.name, collection.id)
    .limit(pageSize + 1)
    .offset(page * pageSize);
  return {
    collections: rows
      .slice(0, pageSize)
      .map((entry) => ({ ...entry, path: [...parentPath, entry.name] })),
    hasNext: rows.length > pageSize,
  };
};

export const listCollections = async (
  ownerId: string,
  { parentId, page }: { parentId: string | null; page: number }
) =>
  await collectionDatabase().transaction(
    async (tx) => {
      const path =
        parentId === null ? [] : await readPath(tx, ownerId, parentId);
      return await directChildren(tx, ownerId, parentId, path, page);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );

interface CollectionSelector {
  id?: string;
  name?: string;
}

const resolveCollection = async (
  tx: DatabaseTransaction,
  ownerId: string,
  { id, name }: CollectionSelector
) => {
  const identifier = id ?? name;
  if (identifier === undefined) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  const [entry, duplicate] = await tx
    .select({
      ...collectionFields,
      purpose: guidanceFields.purpose,
      description: guidanceFields.description,
      notes: guidanceFields.notes,
      defaultView: collection.defaultView,
    })
    .from(collection)
    .where(
      and(
        eq(collection.ownerId, ownerId),
        id === undefined
          ? eq(collection.name, identifier)
          : eq(collection.id, identifier)
      )
    )
    .limit(2);
  if (!entry) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  if (duplicate) {
    throw new ORPCError("CONFLICT", {
      message: "Collection name is ambiguous. Use the Collection ID.",
    });
  }
  return entry;
};

export const openCollection = async (
  ownerId: string,
  { itemPage, ...selector }: CollectionSelector & { itemPage: number }
) =>
  await collectionDatabase().transaction(
    async (tx) => {
      const entry = await resolveCollection(tx, ownerId, selector);
      const path = await readPath(tx, ownerId, entry.id);
      const children = await directChildren(tx, ownerId, entry.id, path, 0);
      const items = await browseCollectionItems(
        tx,
        ownerId,
        entry.id,
        itemPage
      );
      return {
        ...entry,
        path,
        children: children.collections,
        hasMoreChildren: children.hasNext,
        items: items.items,
        hasMoreItems: items.hasNext,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
