import { ORPCError } from "@orpc/server";
import { and, count, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { item } from "@/db/schema/items";
import { countExportAssets } from "@/features/assets/public.server";
import {
  readExportMemberships,
  requireCollection,
  subtreeExportScope,
} from "@/features/collections/public.server";
import { librarySummary, packageContents } from "@/features/export/schemas";
import { listExportItemSummaries } from "@/features/items/public.server";

const readSnapshot = async <T>(
  read: (tx: DatabaseTransaction) => Promise<T>
) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db.transaction(read, {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
};

export const readLibrarySummary = async (ownerId: string) =>
  await readSnapshot(async (tx) => {
    const lifecycles = await tx
      .select({ lifecycle: item.lifecycle, items: count() })
      .from(item)
      .where(eq(item.ownerId, ownerId))
      .groupBy(item.lifecycle);
    const spaces = await tx.execute(sql`
      WITH RECURSIVE space_tree(id, root_id) AS (
        SELECT id, id FROM collection
        WHERE owner_id = ${ownerId} AND parent_id IS NULL
        UNION ALL
        SELECT c.id, t.root_id FROM collection c
        JOIN space_tree t ON c.parent_id = t.id
        WHERE c.owner_id = ${ownerId}
      )
      SELECT space.id, space.name, count(DISTINCT i.id)::int AS items
      FROM space_tree t
      JOIN collection space ON space.id = t.root_id
      LEFT JOIN membership m ON m.collection_id = t.id
      LEFT JOIN item i ON i.id = m.item_id AND i.owner_id = ${ownerId}
      GROUP BY space.id, space.name
      ORDER BY items DESC, space.name, space.id
    `);
    const items = (lifecycle: (typeof lifecycles)[number]["lifecycle"]) =>
      lifecycles.find((entry) => entry.lifecycle === lifecycle)?.items ?? 0;
    return {
      items: {
        active: items("active"),
        archived: items("archived"),
        trashed: items("trashed"),
      },
      spaces: librarySummary.shape.spaces.parse(
        z.unknown().array().parse(spaces)
      ),
      collections: await tx.$count(
        collection,
        and(eq(collection.ownerId, ownerId), isNotNull(collection.parentId))
      ),
      originalFiles: await countExportAssets(tx, ownerId),
    };
  });

export const readPackageContents = async (
  ownerId: string,
  collectionId: string
) =>
  await readSnapshot(async (tx) => {
    await requireCollection({ tx, ownerId }, collectionId);
    const scope = subtreeExportScope(ownerId, collectionId, true);
    const folders = await tx
      .select({ id: collection.id })
      .from(collection)
      .where(
        and(
          eq(collection.ownerId, ownerId),
          inArray(collection.id, scope.collections)
        )
      )
      .orderBy(sql`${collection.createdAt} ASC NULLS FIRST`, collection.name);
    return packageContents.parse({
      folderIds: folders.map(({ id }) => id),
      items: await listExportItemSummaries(tx, ownerId, scope.items),
      memberships: await readExportMemberships(tx, ownerId, scope),
    });
  });
