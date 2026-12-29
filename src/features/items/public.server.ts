import { allItems } from "./server/all-items.server";
import { items as captureProcedures } from "./server/capture.server";
import { detail, trashedDetail } from "./server/detail.server";
import { inbox, inboxEntry, inboxIds } from "./server/inbox.server";
import {
  addTags,
  restoreMany,
  trashMany,
  undoAddTags,
} from "./server/item-batch.server";
import {
  archive,
  archived,
  restore,
  trash,
  trashed,
  unarchive,
} from "./server/lifecycle.server";
import {
  deletePermanently,
  pendingDeletionCleanup,
  retryDeletionCleanup,
} from "./server/permanent-delete.server";
import { listOpen, listPinned, setPinned } from "./server/pins.server";
import {
  deleteRegionComment,
  saveRegionComment,
} from "./server/region-comments.server";
import {
  addRelationship,
  relationshipTargets,
  removeRelationship,
} from "./server/relationships.server";
import { review } from "./server/review.server";
import { update } from "./server/update.server";
import { setValidity } from "./server/verification.server";

export const items = {
  update,
  saveRegionComment,
  deleteRegionComment,
  setValidity,
  ...captureProcedures,
  detail,
  inbox,
  inboxEntry,
  inboxIds,
  allItems,
  review,
  archive,
  archived,
  restore,
  unarchive,
  trash,
  trashMany,
  restoreMany,
  addTags,
  undoAddTags,
  trashed,
  trashedDetail,
  deletePermanently,
  pendingDeletionCleanup,
  retryDeletionCleanup,
  addRelationship,
  removeRelationship,
  relationshipTargets,
  listOpen,
  listPinned,
  setPinned,
};

export { handleAgentAssetDownload } from "./server/agent-download.server";
export { createItemTool } from "./server/agent-create-item.server";
export { reviseItemTool } from "./server/agent-revise-item.server";
export { registerInspectImage } from "./server/agent-image.server";
export { readItemTool } from "./server/agent-item.server";
export { downloadItemPackage } from "./server/item-package.server";
export {
  agentSuccessorSummaryGuidance,
  asAgentSummary,
} from "./server/agent-successors.server";
export {
  groupItemSuccessors,
  itemSuccessorSnapshot,
  listItemSuccessors,
  summarizeItemSuccessors,
} from "./server/successors.server";
export {
  closeAgentEditsForItems,
  lockItem,
  lockItems,
  recordOwnerItemChange,
  recordOwnerItemChanges,
} from "./server/item-record.server";
export {
  activeItemSummarySnapshot,
  galleryPreviewSnapshot,
  itemPreviewAssetId,
  listExportItemSummaries,
  readGalleryItemPreviews,
  resolveItemSummaries,
} from "./server/item-summary.server";

export { contentDocument } from "./content/validation";
export {
  assetNodes,
  assetReferences,
  mapContentAssets,
  originalText,
} from "./content/serialization";
export { readExportItems } from "./server/export-records.server";
export { toMarkdown } from "./content/markdown";
