import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import {
  cleanUpAssets,
  lockItemAssets,
  pendingAssetDeletions,
  queueUnreferencedAssets,
} from "@/features/assets/public.server";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { lockItem } from "./item-record.server";

const cleanupResult = z.object({ pending: z.number().int().nonnegative() });

const database = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};

export const deletePermanently = ownerProcedure
  .input(z.object({ id: z.uuid(), confirmed: z.literal(true) }))
  .output(cleanupResult)
  .handler(async ({ input: { id }, context }) => {
    const db = database();
    const ownerId = context.owner.id;
    const assetIds = await db.transaction(async (tx) => {
      await lockItem(tx, ownerId, id);
      const predicate = and(
        eq(item.id, id),
        eq(item.ownerId, ownerId),
        eq(item.lifecycle, "trashed")
      );
      const [trashed] = await tx
        .select({ id: item.id })
        .from(item)
        .where(predicate);
      if (!trashed) {
        throw new ORPCError("CONFLICT", {
          message: "Only Trashed Items can be permanently deleted.",
        });
      }
      const candidates = await lockItemAssets(tx, ownerId, id);
      await tx.delete(item).where(predicate);
      return await queueUnreferencedAssets(tx, ownerId, candidates);
    });
    // Never perform irreversible R2 operations inside a transaction. The
    // committed outbox is the sole cleanup authority, even across restarts.
    return await cleanUpAssets(db, ownerId, assetIds);
  });

export const pendingDeletionCleanup = ownerProcedure
  .output(cleanupResult)
  .handler(async ({ context }) => {
    const entries = await pendingAssetDeletions(database(), context.owner.id);
    return { pending: entries.length };
  });

export const retryDeletionCleanup = ownerProcedure
  .output(cleanupResult)
  .handler(async ({ context }) => {
    const db = database();
    const ownerId = context.owner.id;
    const entries = await pendingAssetDeletions(db, ownerId);
    return await cleanUpAssets(
      db,
      ownerId,
      entries.map(({ assetId }) => assetId)
    );
  });
