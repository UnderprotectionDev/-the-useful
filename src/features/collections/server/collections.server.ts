import { ORPCError } from "@orpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { user } from "@/db/schema/auth";
import { collection, collectionInitialization } from "@/db/schema/collections";
import {
  collectionId,
  collectionName,
  collectionSummary,
  createCollectionInput,
} from "@/features/collections/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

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

// Serialize hierarchy writes per owner, including first-time initialization.
const withCollections = async <T>(
  ownerId: string,
  operation: (tx: Transaction) => Promise<T>
) =>
  await database().transaction(async (tx) => {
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
    return await operation(tx);
  });

const requireCollection = async (
  tx: Transaction,
  ownerId: string,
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

const requireAvailableName = async (
  tx: Transaction,
  ownerId: string,
  parentId: string | null,
  name: string
) => {
  const [existing] = await tx
    .select({ id: collection.id })
    .from(collection)
    .where(
      and(
        eq(collection.ownerId, ownerId),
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

export const collections = {
  move: ownerProcedure
    .output(collectionSummary)
    .input(z.object({ id: collectionId, parentId: collectionId.nullable() }))
    .handler(
      async ({ context, input }) =>
        await withCollections(context.owner.id, async (tx) => {
          const ownerId = context.owner.id;
          const current = await requireCollection(tx, ownerId, input.id);
          if (current.parentId === input.parentId) {
            return current;
          }
          if (input.parentId !== null) {
            await requireCollection(tx, ownerId, input.parentId);
            const result = await tx.execute<{
              cycle: boolean;
            }>(sql`WITH RECURSIVE descendants(id) AS (
        SELECT id FROM collection WHERE id = ${input.id} AND owner_id = ${ownerId}
        UNION
        SELECT c.id FROM collection c JOIN descendants d ON c.parent_id = d.id WHERE c.owner_id = ${ownerId}
      ) SELECT EXISTS (SELECT 1 FROM descendants WHERE id = ${input.parentId}) AS cycle`);
            if (z.object({ cycle: z.boolean() }).parse(result[0]).cycle) {
              throw new ORPCError("BAD_REQUEST", {
                message:
                  "A Collection cannot move into itself or its descendants.",
              });
            }
          }
          await requireAvailableName(tx, ownerId, input.parentId, current.name);
          await tx
            .update(collection)
            .set({ parentId: input.parentId })
            .where(
              and(eq(collection.id, input.id), eq(collection.ownerId, ownerId))
            );
          return { ...current, parentId: input.parentId };
        })
    ),
  rename: ownerProcedure
    .output(collectionSummary)
    .input(z.object({ id: collectionId, name: collectionName }))
    .handler(
      async ({ context, input }) =>
        await withCollections(context.owner.id, async (tx) => {
          const ownerId = context.owner.id;
          const current = await requireCollection(tx, ownerId, input.id);
          if (current.name === input.name) {
            return current;
          }
          await requireAvailableName(tx, ownerId, current.parentId, input.name);
          await tx
            .update(collection)
            .set({ name: input.name })
            .where(
              and(eq(collection.id, input.id), eq(collection.ownerId, ownerId))
            );
          return { ...current, name: input.name };
        })
    ),
  get: ownerProcedure
    .output(collectionSummary)
    .input(z.object({ id: collectionId }))
    .handler(
      async ({ context, input }) =>
        await withCollections(
          context.owner.id,
          async (tx) => await requireCollection(tx, context.owner.id, input.id)
        )
    ),
  list: ownerProcedure
    .output(collectionSummary.array())
    .handler(
      async ({ context }) =>
        await withCollections(
          context.owner.id,
          async (tx) =>
            await tx
              .select(collectionFields)
              .from(collection)
              .where(eq(collection.ownerId, context.owner.id))
              .orderBy(collection.name, collection.id)
        )
    ),
  create: ownerProcedure
    .output(collectionSummary)
    .input(createCollectionInput)
    .handler(
      async ({ context, input }) =>
        await withCollections(context.owner.id, async (tx) => {
          const ownerId = context.owner.id;
          if (input.parentId !== null) {
            await requireCollection(tx, ownerId, input.parentId);
          }
          await requireAvailableName(tx, ownerId, input.parentId, input.name);
          const result = { id: crypto.randomUUID(), ...input };
          await tx.insert(collection).values({ ...result, ownerId });
          return result;
        })
    ),
};
