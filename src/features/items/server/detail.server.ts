import { ORPCError } from "@orpc/server";
import { and, desc, eq, isNull, isNotNull } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item, itemSource, itemVerification } from "@/db/schema/items";
import { trashedMembershipRemoval } from "@/db/schema/memberships";
import { readSharedItemFiles } from "@/features/assets/public.server";
import { membershipReferences } from "@/features/collections/public.server";
import { findSkillEntry } from "@/features/items/content/skill-entry";
import { readTemplateTargets } from "@/features/items/content/templates";
import { contentDocument } from "@/features/items/content/validation";
import { itemDetail, trashedItemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { visibleIn } from "./item-record.server";
import type { ItemVisibility } from "./item-record.server";
import { readRegionComments } from "./region-comments.server";
import { relationshipReferences } from "./relationship-record.server";
import { readSkillMetadata } from "./skill-metadata.server";
import {
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";

const readDetail = async (
  ownerId: string,
  id: string,
  visibility: ItemVisibility
) => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return await db.transaction(
    async (tx) => {
      const [result] = await tx
        .select({ entry: item, verification: itemVerification })
        .from(item)
        .leftJoin(
          itemVerification,
          and(
            eq(itemVerification.itemId, item.id),
            isNull(itemVerification.retiredAt)
          )
        )
        .where(
          and(eq(item.id, id), eq(item.ownerId, ownerId), visibleIn(visibility))
        );
      if (!result) {
        throw new ORPCError("NOT_FOUND", { message: "Item not found." });
      }
      const { entry, verification } = result;
      const content = contentDocument.parse(entry.content);
      const regionComments = await readRegionComments(tx, id, content);
      const history = await tx
        .select()
        .from(itemVerification)
        .where(
          and(
            eq(itemVerification.itemId, id),
            isNotNull(itemVerification.retiredAt)
          )
        )
        .orderBy(desc(itemVerification.revision));
      const sources = await tx
        .select(storedSourceFields)
        .from(itemSource)
        .where(eq(itemSource.itemId, id));
      const related = await relationshipReferences(tx, ownerId, id, visibility);
      const references = await membershipReferences(tx, ownerId, [
        id,
        ...related.map(({ otherItem }) => otherItem.id),
      ]);
      const memberships = references.get(id) ?? [];
      const relationships = related.map((reference) => {
        const location = references.get(reference.otherItem.id)?.at(0)?.path;
        return location === undefined
          ? reference
          : { ...reference, otherItem: { ...reference.otherItem, location } };
      });
      const trashImpact =
        visibility === "trash"
          ? {
              removedMemberships: await tx
                .select({
                  collectionId: trashedMembershipRemoval.collectionId,
                  path: trashedMembershipRemoval.path,
                })
                .from(trashedMembershipRemoval)
                .where(eq(trashedMembershipRemoval.itemId, id))
                .orderBy(
                  trashedMembershipRemoval.path,
                  trashedMembershipRemoval.collectionId
                ),
              keptFiles: await readSharedItemFiles(tx, ownerId, id),
            }
          : {};
      return {
        ...entry,
        ...trashImpact,
        agentObservationOrigin:
          entry.agentObservation === null ? null : entry.origin,
        agentRevision:
          entry.agentRevisedAt === null
            ? null
            : {
                at: entry.agentRevisedAt.toISOString(),
                files: entry.agentRevisionFiles,
              },
        ...(entry.createdByConnectionId !== null &&
        (entry.agentContentBlocks.length > 0 || entry.agentTags.length > 0)
          ? {
              agentContributions: {
                connectionId: entry.createdByConnectionId,
                origin: entry.origin,
                contentBlocks: [...entry.agentContentBlocks],
                tags: entry.agentTags,
                // Items saved before these were recorded: unedited means the Agent's.
                title:
                  entry.agentTitle === null
                    ? !entry.agentEditLocked
                    : entry.agentTitle === entry.title,
                summary:
                  entry.agentSummary !== null &&
                  entry.agentSummary === entry.description,
              },
            }
          : {}),
        verification,
        verificationHistory: history.flatMap((evidence) =>
          evidence.retiredAt === null
            ? []
            : [{ ...evidence, retiredAt: evidence.retiredAt.toISOString() }]
        ),
        content,
        regionComments,
        sources: sources.map(serializeStoredSource),
        memberships,
        relationships,
        reviewedAt: entry.reviewedAt?.toISOString() ?? null,
        createdAt: entry.createdAt.toISOString(),
        // Items captured before this field existed have not been edited yet.
        updatedAt: (entry.updatedAt ?? entry.createdAt).toISOString(),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
};

export const readLibraryItemDetail = async (ownerId: string, id: string) => {
  const entry = await readDetail(ownerId, id, "library");
  const skill =
    entry.itemType === "Reusable Part" || entry.itemType === null
      ? findSkillEntry(entry.content)
      : undefined;
  const templates =
    entry.itemType === "Reusable Part"
      ? readTemplateTargets(entry.content)
      : [];
  return {
    ...entry,
    ...(skill && { skill }),
    ...(templates.length > 0 && { templates }),
  };
};

export const detail = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .output(itemDetail)
  .handler(async ({ input: { id }, context }) => {
    const entry = await readLibraryItemDetail(context.owner.id, id);
    if (!entry.skill) {
      return entry;
    }
    const metadata = await readSkillMetadata(
      context.owner.id,
      id,
      entry.skill.entryAssetId
    );
    return { ...entry, skill: { ...entry.skill, ...metadata } };
  });

export const trashedDetail = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .output(trashedItemDetail)
  .handler(async ({ input: { id }, context }) =>
    trashedItemDetail.parse(await readDetail(context.owner.id, id, "trash"))
  );
