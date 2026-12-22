import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import type { DatabaseTransaction } from "@/db/client.server";
import { collection } from "@/db/schema/collections";
import { membership } from "@/db/schema/memberships";
import {
  collectionId,
  collectionSummary,
  collectionView,
  setDefaultViewInput,
  createCollectionInput,
  deleteCollectionConsequences,
  deleteCollectionInput,
  moveCollectionInput,
  packageSummary,
  membershipInput,
  renameCollectionInput,
} from "@/features/collections/schemas";
import {
  closeAgentEditsForItems,
  lockItem,
  recordOwnerItemChange,
} from "@/features/items/public.server";
import {
  browseItemPage,
  galleryItemPreview,
  itemPageInput,
} from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import {
  browseCollectionItems,
  collectionOverview,
  readCollectionOverview,
} from "./collection-browse.server";
import { getGuidance, updateGuidance } from "./collection-guidance.server";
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
import { collectionItems } from "./collection-items.server";
import {
  collectionDatabase as database,
  collectionFields,
  requireCollection,
} from "./collection-lookup.server";
import { descendants, subtreeItems } from "./descendants.server";
import {
  addMemberships,
  recordTrashedMembershipRemovals,
  removeMembership,
} from "./memberships.server";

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
  const result = await db.execute(sql`${descendants(ownerId, id)}, affected AS (
    SELECT DISTINCT i.id, i.lifecycle
    FROM membership m JOIN descendants d ON m.collection_id = d.id
    JOIN item i ON i.id = m.item_id AND i.owner_id = ${ownerId}
  ), outcomes AS (
    SELECT lifecycle, EXISTS (
      SELECT 1 FROM membership remaining
      WHERE remaining.item_id = affected.id AND remaining.collection_id NOT IN (SELECT id FROM descendants)
    ) AS has_other_membership
    FROM affected
  )
    SELECT
      EXISTS (SELECT 1 FROM descendants) AS "found",
      greatest((SELECT count(*)::int FROM descendants) - 1, 0) AS "descendantCount",
      count(*)::int AS "itemCount",
      (count(*) FILTER (WHERE has_other_membership))::int AS "otherCollections",
      (count(*) FILTER (WHERE NOT has_other_membership AND lifecycle = 'active'))::int AS "inbox",
      (count(*) FILTER (WHERE NOT has_other_membership AND lifecycle = 'archived'))::int AS "archived",
      (count(*) FILTER (WHERE NOT has_other_membership AND lifecycle = 'trashed'))::int AS "trashed"
    FROM outcomes`);
  const { found, ...impact } = deleteCollectionConsequences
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
  values: { name?: string; parentId?: string | null }
) => {
  await tx
    .update(collection)
    .set(values)
    .where(and(eq(collection.id, id), eq(collection.ownerId, ownerId)));
};

export const collections = {
  ...collectionItems,
  // Counts distinct Items a Collection package contains; Trash is never packaged.
  packageSummary: ownerProcedure
    .input(z.object({ id: collectionId }))
    .output(packageSummary)
    .handler(async ({ context, input }) => {
      const ownerId = context.owner.id;
      const result = await database()
        .execute(sql`${subtreeItems(ownerId, input.id)}
        SELECT
          EXISTS (SELECT 1 FROM descendants) AS "found",
          count(*) FILTER (WHERE lifecycle = 'active')::int AS "activeItemCount",
          count(*) FILTER (WHERE lifecycle = 'archived')::int AS "archivedItemCount"
        FROM subtree_items`);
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
    .output(deleteCollectionConsequences)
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
            await recordTrashedMembershipRemovals(tx, ownerId, subtree);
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
    .output(
      browseItemPage.extend({
        defaultView: collectionView,
        overview: collectionOverview,
        gallery: galleryItemPreview.array(),
      })
    )
    .handler(async ({ context, input }) => {
      const ownerId = context.owner.id;
      return await database().transaction(
        async (tx) => {
          const [[current], result, overview] = await Promise.all([
            tx
              .select({ defaultView: collection.defaultView })
              .from(collection)
              .where(
                and(
                  eq(collection.ownerId, ownerId),
                  eq(collection.id, input.id)
                )
              ),
            browseCollectionItems(tx, ownerId, input.id, input.page),
            readCollectionOverview(tx, ownerId, input.id),
          ]);
          if (!current) {
            throw new ORPCError("NOT_FOUND", {
              message: "Collection not found.",
            });
          }
          return { ...result, ...current, overview };
        },
        { isolationLevel: "repeatable read" }
      );
    }),
  getGuidance,
  updateGuidance,
  listPinned: ownerProcedure
    .output(collectionId.array())
    .handler(async ({ context }) => {
      const rows = await database()
        .select({ id: collection.id })
        .from(collection)
        .where(
          and(
            eq(collection.ownerId, context.owner.id),
            eq(collection.pinned, true)
          )
        )
        .orderBy(collection.name, collection.id);
      return rows.map(({ id }) => id);
    }),
  setPinned: ownerProcedure
    .input(z.object({ id: collectionId, pinned: z.boolean() }))
    .output(z.object({ id: collectionId, pinned: z.boolean() }))
    .handler(async ({ context, input }) => {
      const [saved] = await database()
        .update(collection)
        .set({ pinned: input.pinned })
        .where(
          and(
            eq(collection.id, input.id),
            eq(collection.ownerId, context.owner.id)
          )
        )
        .returning({ id: collection.id, pinned: collection.pinned });
      if (!saved) {
        throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
      }
      return saved;
    }),
  move: ownerProcedure
    .output(collectionSummary)
    .input(moveCollectionInput)
    .handler(
      async ({ context, input }) =>
        await withInitializedHierarchy(context.owner.id, async (hierarchy) => {
          const current = await requireCollection(hierarchy, input.id);
          const name = input.name ?? current.name;
          if (current.parentId === input.parentId && current.name === name) {
            return current;
          }
          if (
            current.parentId !== input.parentId &&
            input.parentId !== null &&
            (await isSelfOrDescendant(hierarchy, input.id, input.parentId))
          ) {
            throw new ORPCError("BAD_REQUEST", {
              message:
                "A Collection cannot move into itself or its descendants.",
            });
          }
          await requirePlacement(hierarchy, input.parentId, name);
          await updateCollection(hierarchy, input.id, {
            name,
            parentId: input.parentId,
          });
          return { ...current, name, parentId: input.parentId };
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
