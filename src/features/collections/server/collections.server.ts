import { ORPCError } from "@orpc/server";
import { and, eq, exists, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { user } from "@/db/schema/auth";
import { collection, collectionInitialization } from "@/db/schema/collections";
import { membership } from "@/db/schema/memberships";
import {
  collectionGuidance,
  collectionId,
  collectionSummary,
  collectionView,
  setDefaultViewInput,
  createCollectionInput,
  deleteCollectionImpact,
  deleteCollectionInput,
  getGuidanceInput,
  moveCollectionInput,
  membershipInput,
  renameCollectionInput,
  updateGuidanceInput,
} from "@/features/collections/schemas";
import {
  browseActiveItemSummaries,
  lockItem,
  touchItem,
} from "@/features/items/public.server";
import { browseItemPage } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { addMemberships, removeMembership } from "./memberships.server";

const initialNames = ["Design", "Engineering", "Product", "AI & Workflows"];
const collectionFields = {
  id: collection.id,
  name: collection.name,
  parentId: collection.parentId,
};
const database = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};
type Transaction = Parameters<
  Parameters<ReturnType<typeof database>["transaction"]>[0]
>[0];

interface Hierarchy {
  tx: Transaction;
  ownerId: string;
}

// Serialize hierarchy writes per owner, including first-time initialization.
const lockAndInitialize = async (tx: Transaction, ownerId: string) => {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
  const initialized = await tx
    .insert(collectionInitialization)
    .values({ ownerId })
    .onConflictDoNothing()
    .returning();
  if (initialized.length) {
    await tx.insert(collection).values(
      initialNames.map((name) => ({
        id: crypto.randomUUID(),
        ownerId,
        name,
      }))
    );
  }
};

const withLockedHierarchy = async <T>(
  ownerId: string,
  operation: (hierarchy: Hierarchy) => Promise<T>
) =>
  await database().transaction(async (tx) => {
    await lockAndInitialize(tx, ownerId);
    return await operation({ tx, ownerId });
  });

// Reads take the write lock only until the initial Spaces exist.
const ensureInitialSpaces = async (ownerId: string) => {
  const [initialized] = await database()
    .select()
    .from(collectionInitialization)
    .where(eq(collectionInitialization.ownerId, ownerId));
  if (!initialized) {
    await database().transaction(async (tx) => {
      await lockAndInitialize(tx, ownerId);
    });
  }
};

const requireCollection = async ({ tx, ownerId }: Hierarchy, id: string) => {
  const [result] = await tx
    .select(collectionFields)
    .from(collection)
    .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
  if (!result) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  return result;
};

const requirePlacement = async (
  hierarchy: Hierarchy,
  parentId: string | null,
  name: string
) => {
  if (parentId !== null) {
    await requireCollection(hierarchy, parentId);
  }
  const [existing] = await hierarchy.tx
    .select({ id: collection.id })
    .from(collection)
    .where(
      and(
        eq(collection.ownerId, hierarchy.ownerId),
        parentId === null
          ? isNull(collection.parentId)
          : eq(collection.parentId, parentId),
        eq(collection.name, name)
      )
    );
  if (existing) {
    throw new ORPCError("CONFLICT", {
      message: "A Collection with this name already exists here.",
    });
  }
};

const descendants = (ownerId: string, id: string) =>
  sql`WITH RECURSIVE descendants(id) AS (
    SELECT id FROM collection WHERE id = ${id} AND owner_id = ${ownerId}
    UNION
    SELECT c.id FROM collection c JOIN descendants d ON c.parent_id = d.id WHERE c.owner_id = ${ownerId}
  )`;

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
  db: Pick<Transaction, "execute">,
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

const guidanceFields = {
  purpose: collection.purpose,
  description: collection.description,
  notes: collection.notes,
  revision: collection.guidanceRevision,
};

const readGuidance = async (ownerId: string, id: string) => {
  const [result] = await database()
    .select(guidanceFields)
    .from(collection)
    .where(and(eq(collection.ownerId, ownerId), eq(collection.id, id)));
  if (!result) {
    throw new ORPCError("NOT_FOUND", { message: "Collection not found." });
  }
  return result;
};

export const collections = {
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
        await withLockedHierarchy(context.owner.id, async ({ tx, ownerId }) => {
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
          // The parent FK is checked at statement end; Membership FKs cascade.
          await tx.execute(sql`${descendants(ownerId, input.id)}
            DELETE FROM collection WHERE id IN (SELECT id FROM descendants)`);
          return { id: input.id };
        })
    ),
  addMembership: ownerProcedure
    .input(membershipInput)
    .output(membershipInput)
    .handler(
      async ({ context, input }) =>
        await withLockedHierarchy(context.owner.id, async ({ tx, ownerId }) => {
          await lockItem(tx, ownerId, input.itemId, "library");
          const added = await addMemberships(tx, ownerId, input.itemId, [
            input.collectionId,
          ]);
          if (added.length > 0) {
            await touchItem(tx, ownerId, input.itemId);
          }
          return input;
        })
    ),
  removeMembership: ownerProcedure
    .input(membershipInput)
    .output(membershipInput)
    .handler(
      async ({ context, input }) =>
        await withLockedHierarchy(context.owner.id, async (hierarchy) => {
          const { tx, ownerId } = hierarchy;
          await lockItem(tx, ownerId, input.itemId, "library");
          await requireCollection(hierarchy, input.collectionId);
          const removed = await removeMembership(
            tx,
            input.itemId,
            input.collectionId
          );
          if (removed) {
            await touchItem(tx, ownerId, input.itemId);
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
    .input(
      z.object({
        id: collectionId,
        page: z.int().min(0).max(1_000_000).default(0),
      })
    )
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
          const result = await browseActiveItemSummaries(
            tx,
            ownerId,
            (itemId) =>
              exists(
                tx
                  .select({ itemId: membership.itemId })
                  .from(membership)
                  .where(
                    and(
                      eq(membership.collectionId, input.id),
                      eq(membership.itemId, itemId)
                    )
                  )
              ),
            input.page
          );
          return { ...result, ...current };
        },
        { isolationLevel: "repeatable read" }
      );
    }),
  getGuidance: ownerProcedure
    .input(getGuidanceInput)
    .output(collectionGuidance)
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
        await withLockedHierarchy(context.owner.id, async (hierarchy) => {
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
        await withLockedHierarchy(context.owner.id, async (hierarchy) => {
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
        await withLockedHierarchy(context.owner.id, async (hierarchy) => {
          await requirePlacement(hierarchy, input.parentId, input.name);
          const result = { id: crypto.randomUUID(), ...input };
          await hierarchy.tx
            .insert(collection)
            .values({ ...result, ownerId: hierarchy.ownerId });
          return result;
        })
    ),
};
