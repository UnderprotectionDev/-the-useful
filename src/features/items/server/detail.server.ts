import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item, itemSource } from "@/db/schema/items";
import { membershipReferences } from "@/features/collections/public.server";
import { contentDocument } from "@/features/items/content/validation";
import { itemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { relationshipReferences } from "./relationship-record.server";
import {
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";

export const detail = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .output(itemDetail)
  .handler(async ({ input: { id }, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const ownerId = context.owner.id;
    return await db.transaction(async (tx) => {
      const [entry] = await tx
        .select()
        .from(item)
        .where(and(eq(item.id, id), eq(item.ownerId, ownerId)));
      if (!entry) {
        throw new ORPCError("NOT_FOUND", { message: "Item not found." });
      }
      const sources = await tx
        .select(storedSourceFields)
        .from(itemSource)
        .where(eq(itemSource.itemId, id));
      const references = await membershipReferences(tx, ownerId, [id]);
      const memberships = references.get(id) ?? [];
      const relationships = await relationshipReferences(tx, ownerId, id);
      return {
        ...entry,
        content: contentDocument.parse(entry.content),
        sources: sources.map(serializeStoredSource),
        memberships,
        relationships,
        createdAt: entry.createdAt.toISOString(),
        // Items captured before this field existed have not been edited yet.
        updatedAt: (entry.updatedAt ?? entry.createdAt).toISOString(),
      };
    });
  });
