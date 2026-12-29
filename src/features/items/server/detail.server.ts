import { ORPCError } from "@orpc/server";
import {
  and,
  desc,
  eq,
  inArray,
  getTableColumns,
  isNull,
  isNotNull,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import type { DatabaseTransaction } from "@/db/client.server";
import { jsonRows } from "@/db/json-rows.server";
import { item, itemSource, itemVerification } from "@/db/schema/items";
import { trashedMembershipRemoval } from "@/db/schema/memberships";
import {
  asImageSizes,
  imageSizeSnapshot,
  readSharedItemFiles,
} from "@/features/assets/public.server";
import {
  membershipReferenceSnapshot,
  resolveMembershipReferences,
} from "@/features/collections/public.server";
import { findSkillEntry } from "@/features/items/content/skill-entry";
import { readTemplateTargets } from "@/features/items/content/templates";
import { contentDocument } from "@/features/items/content/validation";
import { itemDetail, trashedItemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { currentOwnedAssetIds } from "./content-asset-records.server";
import { visibleIn } from "./item-record.server";
import type { ItemVisibility } from "./item-record.server";
import {
  itemPreviewAssetId,
  readGalleryItemPreviews,
} from "./item-summary.server";
import {
  asRegionComment,
  currentImageIds,
  regionCommentSnapshot,
} from "./region-comments.server";
import {
  asRelationshipReference,
  relationshipReferenceFields,
  relationshipReferenceRows,
} from "./relationship-record.server";
import { readSkillMetadata } from "./skill-metadata.server";
import {
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";
import {
  asItemSuccessor,
  successorFields,
  successorRows,
} from "./successors.server";

const database = () => {
  const db = getDatabase();
  if (!db) {
    throw new ORPCError("INTERNAL_SERVER_ERROR");
  }
  return db;
};

const readTrashPreview = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string
) => {
  const [image] = await tx
    .select({ previewAssetId: itemPreviewAssetId(tx, ownerId) })
    .from(item)
    .where(eq(item.id, id));
  const [preview] = await readGalleryItemPreviews(tx, ownerId, [id]);
  return { previewAssetId: image?.previewAssetId ?? null, preview };
};

const readDetail = async (
  db: Pick<DatabaseTransaction, "$with" | "select" | "with">,
  ownerId: string,
  id: string,
  visibility: ItemVisibility
) => {
  const related = db
    .$with("related_items")
    .as(relationshipReferenceRows(db, ownerId, id, visibility));
  const rows = membershipReferenceSnapshot(db, ownerId, (memberId) =>
    or(
      eq(memberId, id),
      inArray(memberId, db.select({ id: related.otherItemId }).from(related))
    )
  );
  const images = sql<string[]>`ARRAY(
    SELECT (ref #>> '{}')::uuid
    FROM jsonb_path_query(${item.content}, 'strict $.doc.content.** ? (@.type == "image").attrs.assetId') AS ref
  )`;
  const [result] = await db
    .with(related)
    .select({
      entry: item,
      verification: itemVerification,
      history: jsonRows(
        db
          .select()
          .from(itemVerification)
          .where(
            and(
              eq(itemVerification.itemId, id),
              isNotNull(itemVerification.retiredAt)
            )
          )
          .orderBy(desc(itemVerification.revision)),
        getTableColumns(itemVerification)
      ),
      sources: jsonRows(
        db
          .select(storedSourceFields)
          .from(itemSource)
          .where(eq(itemSource.itemId, id)),
        storedSourceFields
      ),
      comments: regionCommentSnapshot(db, id, images),
      related: jsonRows(db.select().from(related), relationshipReferenceFields),
      successors: jsonRows(successorRows(db, ownerId, [id]), successorFields),
      ...rows,
      images:
        visibility === "library"
          ? imageSizeSnapshot(db, ownerId, images)
          : sql<[]>`'[]'::json`,
      assets:
        visibility === "library"
          ? currentOwnedAssetIds(db, ownerId, id)
          : sql<string[]>`ARRAY[]::uuid[]`,
    })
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
  const { entry, verification, history, sources, comments } = result;
  const content = contentDocument.parse(entry.content);
  const regionComments = comments.map(asRegionComment);
  const references = resolveMembershipReferences(
    result.collections,
    result.memberships
  );
  const memberships = references.get(id) ?? [];
  const relationships = result.related.map((row) => {
    const reference = asRelationshipReference(row);
    const location = references.get(reference.otherItem.id)?.at(0)?.path;
    return location === undefined
      ? reference
      : { ...reference, otherItem: { ...reference.otherItem, location } };
  });
  const detail = {
    ...entry,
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
        : [
            {
              ...evidence,
              retiredAt: new Date(evidence.retiredAt).toISOString(),
            },
          ]
    ),
    content,
    regionComments,
    sources: sources.map(serializeStoredSource),
    memberships,
    relationships,
    supersededBy: result.successors.map(asItemSuccessor),
    reviewedAt: entry.reviewedAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    // Items captured before this field existed have not been edited yet.
    updatedAt: (entry.updatedAt ?? entry.createdAt).toISOString(),
  };
  return {
    detail,
    imageSizes:
      currentImageIds(content).length > 0
        ? asImageSizes(result.images)
        : undefined,
    assetIds: result.assets,
  };
};

const readLibraryDetail = async (ownerId: string, id: string) => {
  const {
    detail: entry,
    imageSizes,
    assetIds,
  } = await readDetail(database(), ownerId, id, "library");
  const skill =
    entry.itemType === "Reusable Part" || entry.itemType === null
      ? findSkillEntry(entry.content)
      : undefined;
  const templates =
    entry.itemType === "Reusable Part"
      ? readTemplateTargets(entry.content)
      : [];
  return {
    entry: {
      ...entry,
      ...(skill && { skill }),
      ...(templates.length > 0 && { templates }),
    },
    imageSizes,
    assetIds,
  };
};

export const readLibraryItemDetail = async (ownerId: string, id: string) => {
  const { entry } = await readLibraryDetail(ownerId, id);
  return entry;
};

export const detail = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .output(itemDetail)
  .handler(async ({ input: { id }, context }) => {
    const { entry, imageSizes, assetIds } = await readLibraryDetail(
      context.owner.id,
      id
    );
    const metadata =
      entry.skill && assetIds.includes(entry.skill.entryAssetId.toLowerCase())
        ? await readSkillMetadata(entry.skill.entryAssetId)
        : null;
    return {
      ...entry,
      ...(imageSizes !== undefined && { imageSizes }),
      ...(entry.skill && { skill: { ...entry.skill, ...metadata } }),
    };
  });

export const trashedDetail = ownerProcedure
  .input(z.object({ id: z.uuid() }))
  .output(trashedItemDetail)
  .handler(async ({ input: { id }, context }) => {
    const ownerId = context.owner.id;
    return await database().transaction(
      async (tx) => {
        const { detail: entry } = await readDetail(tx, ownerId, id, "trash");
        return trashedItemDetail.parse({
          ...entry,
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
          ...(await readTrashPreview(tx, ownerId, id)),
          keptFiles: await readSharedItemFiles(tx, ownerId, id),
        });
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  });
