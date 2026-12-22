import { ORPCError } from "@orpc/server";
import { and, eq, gt, isNull, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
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

interface ItemEdit {
  canonical: typeof item.$inferSelect;
  fields: EditedProperties;
  document: ContentDocument | undefined;
  sourcesChanged: boolean;
  preserveVerification: boolean;
}

// Whether an edit changes what a Verified Item was checked for.
const changesVerifiedItem = ({
  canonical,
  fields,
  document,
  sourcesChanged,
  preserveVerification,
}: ItemEdit) => {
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

const retireCurrentVerification = async (
  tx: DatabaseTransaction,
  id: string,
  { reinstatable }: { reinstatable: boolean }
) => {
  await tx
    .update(itemVerification)
    .set({ retiredAt: sql`clock_timestamp()`, reinstatable })
    .where(
      and(eq(itemVerification.itemId, id), isNull(itemVerification.retiredAt))
    );
};

// Code, file, Source and Compatibility changes cannot be confirmed as writing
// corrections afterwards, whatever later edits look like.
const settleRetiredVerification = async (
  tx: DatabaseTransaction,
  id: string
) => {
  await tx
    .update(itemVerification)
    .set({ reinstatable: false })
    .where(
      and(
        eq(itemVerification.itemId, id),
        eq(itemVerification.reinstatable, true)
      )
    );
};

// Makes the latest retired evidence current again when the owner confirms that
// the edits since then only corrected the writing.
const reinstateVerification = async (
  tx: DatabaseTransaction,
  id: string,
  revision: number
) => {
  const other = alias(itemVerification, "other");
  const reinstated = await tx
    .update(itemVerification)
    .set({ retiredAt: null, reinstatable: false })
    .where(
      and(
        eq(itemVerification.itemId, id),
        eq(itemVerification.revision, revision),
        eq(itemVerification.reinstatable, true),
        notExists(
          tx
            .select({ revision: other.revision })
            .from(other)
            .where(
              and(
                eq(other.itemId, id),
                gt(other.revision, itemVerification.revision)
              )
            )
        )
      )
    )
    .returning({ revision: itemVerification.revision });
  return reinstated.length > 0;
};

// Keeps the evidence in step with an edit and returns the Item's Validity.
export const updateVerification = async (
  tx: DatabaseTransaction,
  {
    reinstateVerificationRevision,
    ...edit
  }: ItemEdit & { reinstateVerificationRevision: number | undefined }
): Promise<typeof item.$inferSelect.validity> => {
  const { id, validity } = edit.canonical;
  const technical = changesVerifiedItem({
    ...edit,
    preserveVerification: true,
  });
  if (validity === "verified" && changesVerifiedItem(edit)) {
    await retireCurrentVerification(tx, id, { reinstatable: !technical });
    return "needs-reverification";
  }
  if (technical) {
    await settleRetiredVerification(tx, id);
  }
  if (
    validity === "needs-reverification" &&
    reinstateVerificationRevision !== undefined &&
    !changesVerifiedItem(edit) &&
    (await reinstateVerification(tx, id, reinstateVerificationRevision))
  ) {
    return "verified";
  }
  return validity;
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
      await retireCurrentVerification(tx, id, { reinstatable: false });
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
