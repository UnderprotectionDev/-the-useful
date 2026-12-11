import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";

export const collectionFields = {
  id: collection.id,
  name: collection.name,
  parentId: collection.parentId,
};
export const requireCollection = async (
  { tx, ownerId }: { tx: DatabaseTransaction; ownerId: string },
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
