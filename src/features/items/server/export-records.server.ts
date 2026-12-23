import { and, eq, getTableColumns, gt, inArray } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { DatabaseTransaction } from "@/db/client.server";
import {
  item,
  itemAsset,
  itemRegionComment,
  itemSource,
  itemVerification,
  relationship,
} from "@/db/schema/items";
import { contentFilePresentation } from "@/features/items/content/serialization";
import { findSkillEntry } from "@/features/items/content/skill-entry";
import { readTemplateTargets } from "@/features/items/content/templates";
import { contentDocument } from "@/features/items/content/validation";

import { asRegionComment, commentFields } from "./region-comments.server";
import {
  serializeStoredSource,
  storedSourceFields,
} from "./stored-source.server";

const itemFields = {
  id: item.id,
  title: item.title,
  content: item.content,
  notes: item.notes,
  description: item.description,
  usage: item.usage,
  scope: item.scope,
  compatibility: item.compatibility,
  revision: item.revision,
  agentEditLocked: item.agentEditLocked,
  createdByConnectionId: item.createdByConnectionId,
  agentDescription: item.agentDescription,
  agentDescriptionOrigin: item.agentDescriptionOrigin,
  agentObservation: item.agentObservation,
  agentContentBlocks: item.agentContentBlocks,
  agentTags: item.agentTags,
  agentAssetIds: item.agentAssetIds,
  agentTitle: item.agentTitle,
  agentSummary: item.agentSummary,
  agentRevisedAt: item.agentRevisedAt,
  agentRevisionFiles: item.agentRevisionFiles,
  itemType: item.itemType,
  stance: item.stance,
  tags: item.tags,
  lifecycle: item.lifecycle,
  previousLifecycle: item.previousLifecycle,
  maturity: item.maturity,
  reviewedAt: item.reviewedAt,
  validity: item.validity,
  origin: item.origin,
  pinned: item.pinned,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
};

// `itemIds` is an optional subquery limiting the export to selected Items.
// Relationships are kept only when both ends are selected.
export const readExportItems = async (
  tx: DatabaseTransaction,
  ownerId: string,
  itemIds?: SQL
) => {
  const scope = and(
    eq(item.ownerId, ownerId),
    itemIds && inArray(item.id, itemIds)
  );
  const target = alias(item, "relationship_target");
  const sources = await tx
    .select({
      id: itemSource.id,
      itemId: itemSource.itemId,
      ...storedSourceFields,
    })
    .from(itemSource)
    .innerJoin(item, eq(item.id, itemSource.itemId))
    .where(scope)
    .orderBy(itemSource.id);
  const verifications = await tx
    .select(getTableColumns(itemVerification))
    .from(itemVerification)
    .innerJoin(item, eq(item.id, itemVerification.itemId))
    .where(scope)
    .orderBy(itemVerification.itemId, itemVerification.revision);
  const relationships = await tx
    .select({
      sourceItemId: relationship.sourceItemId,
      targetItemId: relationship.targetItemId,
      type: relationship.type,
      origin: relationship.origin,
      createdByConnectionId: relationship.createdByConnectionId,
    })
    .from(relationship)
    .innerJoin(item, eq(item.id, relationship.sourceItemId))
    .innerJoin(target, eq(target.id, relationship.targetItemId))
    .where(
      and(
        scope,
        eq(target.ownerId, ownerId),
        itemIds && inArray(target.id, itemIds)
      )
    )
    .orderBy(
      relationship.sourceItemId,
      relationship.targetItemId,
      relationship.type
    );
  const currentAssets = await tx
    .select({ itemId: itemAsset.itemId, assetId: itemAsset.assetId })
    .from(itemAsset)
    .innerJoin(item, eq(item.id, itemAsset.itemId))
    .where(scope);
  const comments = await tx
    .select({
      ...commentFields,
      itemId: itemRegionComment.itemId,
      createdRevision: itemRegionComment.createdRevision,
    })
    .from(itemRegionComment)
    .innerJoin(item, eq(item.id, itemRegionComment.itemId))
    .where(scope)
    .orderBy(
      itemRegionComment.itemId,
      itemRegionComment.createdRevision,
      itemRegionComment.id
    );

  const attachmentKeys = new Set(
    currentAssets.map(({ itemId, assetId }) => `${itemId}/${assetId}`)
  );
  const serializeItem = ({
    content: storedContent,
    updatedAt,
    ...entry
  }: Pick<typeof item.$inferSelect, keyof typeof itemFields>) => {
    const content = contentDocument.parse(storedContent);
    const reusablePart = entry.itemType === "Reusable Part";
    // Attribution affects the reading layout. Export uses the stored files.
    const { files, storedPreviews } = contentFilePresentation(
      content,
      reusablePart
    );
    if (
      files.some(
        ({ attrs }) => !attachmentKeys.has(`${entry.id}/${attrs.assetId}`)
      )
    ) {
      throw new Error("A current Item attachment is missing.");
    }
    return {
      ...entry,
      content,
      updatedAt: updatedAt ?? entry.createdAt,
      staticPreviewAssetIds: [
        ...new Set(storedPreviews.map(({ attrs }) => attrs.assetId)),
      ],
      skill:
        reusablePart || entry.itemType === null
          ? findSkillEntry(content)
          : null,
      templates: reusablePart ? readTemplateTargets(content) : [],
    };
  };
  const items: ReturnType<typeof serializeItem>[] = [];
  const pageSize = 512;
  let afterId: string | undefined;
  for (;;) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each page uses the last UUID of the preceding page.
    const page = await tx
      .select(itemFields)
      .from(item)
      .where(
        and(scope, afterId === undefined ? undefined : gt(item.id, afterId))
      )
      .orderBy(item.id)
      .limit(pageSize);
    items.push(...page.map(serializeItem));
    afterId = page.at(-1)?.id;
    if (page.length < pageSize) {
      break;
    }
  }
  return {
    items,
    sources: sources.map(({ id, itemId, ...source }) => ({
      id,
      itemId,
      ...serializeStoredSource(source),
    })),
    verifications,
    relationships,
    regionComments: comments.map(({ itemId, createdRevision, ...comment }) => ({
      itemId,
      createdRevision,
      ...asRegionComment(comment),
    })),
  };
};
