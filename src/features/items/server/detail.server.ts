import { ORPCError } from "@orpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item, itemContent, itemSource } from "@/db/schema/items";
import { membershipPaths } from "@/features/collections/public.server";
import { itemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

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
      const contents = await tx
        .select({ content: itemContent.content })
        .from(itemContent)
        .where(eq(itemContent.itemId, id))
        .orderBy(asc(itemContent.position));
      const sources = await tx
        .select({
          url: itemSource.url,
          project: itemSource.project,
          commit: itemSource.commit,
          document: itemSource.document,
          metadata: itemSource.metadata,
        })
        .from(itemSource)
        .where(eq(itemSource.itemId, id));
      const paths = await membershipPaths(tx, ownerId, [id]);
      return {
        ...entry,
        content: contents.map(({ content }) => content),
        sources: sources.map(({ project, commit, document, ...source }) => ({
          ...source,
          project: project ?? undefined,
          commit: commit ?? undefined,
          document: document ?? undefined,
        })),
        membershipPaths: paths.get(id) ?? [],
        createdAt: entry.createdAt.toISOString(),
        // Items captured before this field existed have not been edited yet.
        updatedAt: (entry.updatedAt ?? entry.createdAt).toISOString(),
      };
    });
  });
