import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction } from "@/db/client.server";
import { apikey } from "@/db/schema/auth";
import { collection } from "@/db/schema/collections";
import { membership } from "@/db/schema/memberships";
import { connectionName } from "@/features/agent-access/schemas";
import {
  collectionGuidance,
  collectionGuidanceDetail,
  collectionId,
  collectionSummary,
  collectionView,
  setDefaultViewInput,
  createCollectionInput,
  deleteCollectionImpact,
  deleteCollectionInput,
  getGuidanceInput,
  moveCollectionInput,
  packageSummary,
  membershipInput,
  renameCollectionInput,
  updateGuidanceInput,
} from "@/features/collections/schemas";
import {
  closeAgentEditsForItems,
  lockItem,
  recordOwnerItemChange,
} from "@/features/items/public.server";
import { browseItemPage, itemPageInput } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { browseCollectionItems } from "./collection-browse.server";
import type { Hierarchy } from "./collection-hierarchy.server";
import {
  findSibling,
  insertCollection,
  withHierarchyLock,
} from "./collection-hierarchy.server";
import {
  ensureInitialSpaces,
  initializeSpaces,
} from "./collection-initialization.server";
import {
  collectionDatabase as database,
  collectionFields,
  collectionOriginFields,
  collectionOriginMatch,
  guidanceFields,
  requireCollection,
} from "./collection-lookup.server";
import { descendants } from "./descendants.server";
import { addMemberships, removeMembership } from "./memberships.server";

const withInitializedHierarchy = async <T>(
  ownerId: string,
  operation: (hierarchy: Hierarchy) => Promise<T>
) =>
  await withHierarchyLock(ownerId, async (hierarchy) => {
    await initializeSpaces(hierarchy.tx, ownerId);
    return await operation(hierarchy);
  });

const requirePlacement = async (
  hierarchy: Hierarchy,
  parentId: string | null,
  name: string
) => {
  if (parentId !== null) {
    await requireCollection(hierarchy, parentId);
  }
  if (await findSibling(hierarchy, parentId, name)) {
    throw new ORPCError("CONFLICT", {
      message: "A Collection with this name already exists here.",
    });
  }
};

const isSelfOrDescendant = async (
  { tx, ownerId }: Hierarchy,
  id: string,
  candidateId: string
) => {
  const result = await tx.execute<{ cycle: boolean }>(
    sql`${descendants(ownerId, id)} SELECT EXISTS (SELECT 1 FROM descendants WHERE id = ${candidateId}) AS cycle`
  );
  return z.object({ cycle: z.boolean() }).parse(result[0]).cycle;
};

const readDeleteImpact = async (
  db: Pick<DatabaseTransaction, "execute">,
  ownerId: string,
  id: string
) => {
  const result = await db.execute(sql`${descendants(ownerId, id)}
    SELECT
      EXISTS (SELECT 1 FROM descendants) AS "found",
      greatest((SELECT count(*)::int FROM descendants) - 1, 0) AS "descendantCount",
      (SELECT count(DISTINCT m.item_id)::int FROM membership m
        JOIN descendants d ON m.collection_id = d.id) AS "itemCount"`);
  const { found, ...impact } = deleteCollectionImpact
    .extend({ found: z.boolean() })
    .parse(result[0]);
  if (!found) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  return impact;
};

const updateCollection = async (
  { tx, ownerId }: Hierarchy,
  id: string,
  values: { name: string } | { parentId: string | null }
) => {
  await tx
    .update(collection)
    .set(values)
    .where(and(eq(collection.id, id), eq(collection.ownerId, ownerId)));
};

const readGuidance = async (ownerId: string, id: string) => {
  const [result] = await database()
    .select({
      ...guidanceFields,
      origin: collectionOriginFields,
    })
    .from(collection)
    .leftJoin(apikey, collectionOriginMatch(ownerId))
    .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
  if (!result) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  const { origin, ...guidance } = result;
  if (!origin) {
    return guidance;
  }
  return {
    ...guidance,
    origin: { ...origin, name: connectionName(origin.name) },
  };
};

export const collections = {
  // Counts distinct Items a Collection package contains; Trash is never packaged.
  packageSummary: ownerProcedure
    .input(z.object({ id: collectionId }))
    .output(packageSummary)
    .handler(async ({ context, input }) => {
      const ownerId = context.owner.id;
      const result = await database()
        .execute(sql`${descendants(ownerId, input.id)}
        SELECT
          EXISTS (SELECT 1 FROM descendants) AS "found",
          count(DISTINCT i.id) FILTER (WHERE i.lifecycle = 'active')::int AS "activeItemCount",
          count(DISTINCT i.id) FILTER (WHERE i.lifecycle = 'archived')::int AS "archivedItemCount"
        FROM membership m
        JOIN descendants d ON m.collection_id = d.id
        JOIN item i ON i.id = m.item_id AND i.owner_id = ${ownerId}`);
      const { found, ...summary } = packageSummary
        .extend({ found: z.boolean() })
        .parse(result[0]);
      if (!found) {
        throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
      }
      return summary;
    }),
  deleteImpact: ownerProcedure
    .input(z.object({ id: collectionId }))
    .output(deleteCollectionImpact)
    .handler(
      async ({ context, input }) =>
        await readDeleteImpact(database(), context.owner.id, input.id)
    ),
  delete: ownerProcedure
    .input(deleteCollectionInput)
    .output(z.object({ id: collectionId }))
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(
          context.owner.id,
          async ({ tx, ownerId }) => {
            const impact = await readDeleteImpact(tx, ownerId, input.id);
            if (
              impact.descendantCount !== input.descendantCount ||
              impact.itemCount !== input.itemCount
            ) {
              throw new ORPCError("CONFLICT", {
                message:
                  "Deletion impact changed. Review the updated counts and confirm again.",
              });
            }
            const subtree = descendants(ownerId, input.id);
            await closeAgentEditsForItems(
              tx,
              ownerId,
              sql`${subtree}
              SELECT ${membership.itemId}
              FROM ${membership}
              JOIN descendants ON ${membership.collectionId} = descendants.id`
            );
            // The parent FK is checked at statement end; Membership FKs cascade.
            await tx.execute(sql`${subtree}
            DELETE FROM collection WHERE id IN (SELECT id FROM descendants)`);
            return { id: input.id };
          }
        )
    ),
  addMembership: ownerProcedure
    .input(membershipInput)
    .output(membershipInput)
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(
          context.owner.id,
          async ({ tx, ownerId }) => {
            await lockItem(tx, ownerId, input.itemId, "library");
            const added = await addMemberships(tx, ownerId, input.itemId, [
              input.collectionId,
            ]);
            if (added.length > 0) {
              await recordOwnerItemChange(tx, ownerId, input.itemId);
            }
            return input;
          }
        )
    ),
  removeMembership: ownerProcedure
    .input(membershipInput)
    .output(membershipInput)
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(context.owner.id, async (hierarchy) => {
          const { tx, ownerId } = hierarchy;
          await lockItem(tx, ownerId, input.itemId, "library");
          await requireCollection(hierarchy, input.collectionId);
          const removed = await removeMembership(
            tx,
            input.itemId,
            input.collectionId
          );
          if (removed) {
            await recordOwnerItemChange(tx, ownerId, input.itemId);
          }
          return input;
        })
    ),
  setDefaultView: ownerProcedure
    .input(setDefaultViewInput)
    .output(setDefaultViewInput)
    .handler(async ({ input, context }) => {
      const [saved] = await database()
        .update(collection)
        .set({ defaultView: input.defaultView })
        .where(
          and(
            eq(collection.ownerId, context.owner.id),
            eq(collection.id, input.id)
          )
        )
        .returning({ id: collection.id, defaultView: collection.defaultView });
      if (!saved) {
        throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
      }
      return saved;
    }),
  listItems: ownerProcedure
    .input(z.object({ id: collectionId, page: itemPageInput.shape.page }))
    .output(browseItemPage.extend({ defaultView: collectionView }))
    .handler(async ({ context, input }) => {
      const ownerId = context.owner.id;
      return await database().transaction(
        async (tx) => {
          const [current] = await tx
            .select({ defaultView: collection.defaultView })
            .from(collection)
            .where(
              and(eq(collection.ownerId, ownerId), eq(collection.id, input.id))
            );
          if (!current) {
            throw new ORPCError("NOT_FOUND", {
              message: "Collection not found.",
            });
          }
          const result = await browseCollectionItems(
            tx,
            ownerId,
            input.id,
            input.page
          );
          return { ...result, ...current };
        },
        { isolationLevel: "repeatable read" }
      );
    }),
  getGuidance: ownerProcedure
    .input(getGuidanceInput)
    .output(collectionGuidanceDetail)
    .handler(
      async ({ context, input }) =>
        await readGuidance(context.owner.id, input.id)
    ),
  updateGuidance: ownerProcedure
    .input(updateGuidanceInput)
    .output(collectionGuidance)
    .handler(async ({ context, input }) => {
      const { id, revision, purpose, description, notes } = input;
      const [updated] = await database()
        .update(collection)
        .set({
          purpose,
          description,
          notes,
          guidanceRevision: sql`${collection.guidanceRevision} + 1`,
        })
        .where(
          and(
            eq(collection.ownerId, context.owner.id),
            eq(collection.id, id),
            eq(collection.guidanceRevision, revision)
          )
        )
        .returning(guidanceFields);
      if (!updated) {
        await readGuidance(context.owner.id, id);
        throw new ORPCError("CONFLICT", {
          message: "Guidance changed in another session.",
        });
      }
      return updated;
    }),
  move: ownerProcedure
    .output(collectionSummary)
    .input(moveCollectionInput)
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(context.owner.id, async (hierarchy) => {
          const current = await requireCollection(hierarchy, input.id);
          if (current.parentId === input.parentId) {
            return current;
          }
          if (
            input.parentId !== null &&
            (await isSelfOrDescendant(hierarchy, input.id, input.parentId))
          ) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                "A Collection cannot move into itself or its descendants.",
            });
          }
          await requirePlacement(hierarchy, input.parentId, current.name);
          await updateCollection(hierarchy, input.id, {
            parentId: input.parentId,
          });
          return { ...current, parentId: input.parentId };
        })
    ),
  rename: ownerProcedure
    .output(collectionSummary)
    .input(renameCollectionInput)
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(context.owner.id, async (hierarchy) => {
          const current = await requireCollection(hierarchy, input.id);
          if (current.name === input.name) {
            return current;
          }
          await requirePlacement(hierarchy, current.parentId, input.name);
          await updateCollection(hierarchy, input.id, { name: input.name });
          return { ...current, name: input.name };
        })
    ),
  list: ownerProcedure
    .output(collectionSummary.array())
    .handler(async ({ context }) => {
      await ensureInitialSpaces(context.owner.id);
      return await database()
        .select(collectionFields)
        .from(collection)
        .where(eq(collection.ownerId, context.owner.id))
        .orderBy(collection.name, collection.id);
    }),
  create: ownerProcedure
    .output(collectionSummary)
    .input(createCollectionInput)
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(context.owner.id, async (hierarchy) => {
          await requirePlacement(hierarchy, input.parentId, input.name);
          return await insertCollection(hierarchy, input);
        })
    ),
};
