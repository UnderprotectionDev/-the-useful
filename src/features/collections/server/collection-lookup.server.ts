import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { getDatabase } from "@/db/client.server";
import { apikey } from "@/db/schema/auth";
import { collection } from "@/db/schema/collections";

export const collectionDatabase = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};

export const collectionFields = {
  id: collection.id,
  name: collection.name,
  parentId: collection.parentId,
};

export const guidanceFields = {
  purpose: collection.purpose,
  description: collection.description,
  notes: collection.notes,
  revision: collection.guidanceRevision,
};

export const collectionOriginFields = {
  connectionId: apikey.id,
  name: apikey.name,
};

export const collectionOriginMatch = (ownerId: string) =>
  and(
    eq(apikey.id, collection.createdByConnectionId),
    eq(apikey.referenceId, ownerId)
  );

export const collectionParentFilter = (parentId: string | null) =>
  parentId === null
    ? isNull(collection.parentId)
    : eq(collection.parentId, parentId);

export const requireCollection = async (
  { tx, ownerId }: { tx: Pick<DatabaseTransaction, "select">; ownerId: string },
  id: string
) => {
  const [result] = await tx
    .select(collectionFields)
    .from(collection)
    .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
  if (!result) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  return result;
};
