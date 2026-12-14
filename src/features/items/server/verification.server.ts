import { ORPCError } from "@orpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { item, itemVerification } from "@/db/schema/items";
import type { ContentDocument } from "@/features/items/content/schema";
import {
  sameContent,
  sameTechnicalContent,
} from "@/features/items/content/validation";
import type { updateItemInput } from "@/features/items/schemas";
import { setValidityInput } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { checkRevision } from "./item-record.server";

type EditedProperties = Pick<
  z.infer<typeof updateItemInput>,
  "description" | "notes" | "usage" | "scope" | "stance" | "compatibility"
>;

export const shouldInvalidateVerification = ({
  canonical,
  fields,
  document,
  sourcesChanged,
  preserveVerification,
}: {
  canonical: typeof item.$inferSelect;
  fields: EditedProperties;
  document: ContentDocument | undefined;
  sourcesChanged: boolean;
  preserveVerification: boolean;
}) => {
  if (canonical.validity !== "verified") {
    return false;
  }
  const changed = (key: Exclude<keyof EditedProperties, "stance">) =>
    fields[key] !== undefined && fields[key] !== canonical[key];
  if (sourcesChanged || changed("compatibility")) {
    return true;
  }
  if (preserveVerification) {
    return (
      document !== undefined &&
      !sameTechnicalContent(canonical.content, document)
    );
  }
  const ruleScope =
    (fields.stance ?? canonical.stance) === "rule" ||
    (canonical.stance === "rule" && fields.scope === null);
  return (
    (document !== undefined && !sameContent(canonical.content, document)) ||
    changed("description") ||
    changed("notes") ||
    changed("usage") ||
    // Rule scope belongs to Stance, not technical assessment.
    (!ruleScope && changed("scope"))
  );
};

export const retireCurrentVerification = async (
  tx: DatabaseTransaction,
  id: string
) => {
  await tx
    .update(itemVerification)
    .set({ retiredAt: sql`clock_timestamp()` })
    .where(
      and(eq(itemVerification.itemId, id), isNull(itemVerification.retiredAt))
    );
};

export const setValidity = ownerProcedure
  .input(setValidityInput)
  .output(z.object({ revision: z.number().int().nonnegative() }))
  .handler(async ({ input, context }) => {
    const db = getDatabase();
    if (!db) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }
    const { id, revision, validity } = input;
    const predicate = and(eq(item.id, id), eq(item.ownerId, context.owner.id));
    return await db.transaction(async (tx) => {
      const [entry] = await tx
        .select()
        .from(item)
        .where(predicate)
        .for("update");
      const canonical = checkRevision(entry, revision);
      await retireCurrentVerification(tx, id);
      if (input.validity === "verified") {
        await tx.insert(itemVerification).values({
          ...input.evidence,
          itemId: id,
          revision,
          origin: "user",
        });
      }
      const [saved] = await tx
        .update(item)
        .set({
          validity,
          agentEditLocked:
            validity === "verified" || validity !== canonical.validity
              ? true
              : undefined,
          revision: sql`${item.revision} + 1`,
          updatedAt: sql`clock_timestamp()`,
        })
        .where(predicate)
        .returning({ revision: item.revision });
      if (!saved) {
        throw new ORPCError("INTERNAL_SERVER_ERROR");
      }
      return saved;
    });
  });
