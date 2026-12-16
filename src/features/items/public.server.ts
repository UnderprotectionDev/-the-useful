import { allItems } from "./server/all-items.server";
import { items as captureProcedures } from "./server/capture.server";
import { detail, trashedDetail } from "./server/detail.server";
import { inbox } from "./server/inbox.server";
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
import { saveRegionComment } from "./server/region-comments.server";
import {
  addRelationship,
  relationshipTargets,
} from "./server/relationships.server";
import { review } from "./server/review.server";
import { update } from "./server/update.server";
import { setValidity } from "./server/verification.server";

export const items = {
  update,
  saveRegionComment,
  setValidity,
  ...captureProcedures,
  detail,
  inbox,
  allItems,
  review,
  archive,
  archived,
  restore,
  unarchive,
  trash,
  trashed,
  trashedDetail,
  deletePermanently,
  pendingDeletionCleanup,
  retryDeletionCleanup,
  addRelationship,
  relationshipTargets,
};

export { handleAgentAssetDownload } from "./server/agent-download.server";
export { createItemTool } from "./server/agent-create-item.server";
export { reviseItemTool } from "./server/agent-revise-item.server";
export { registerInspectImage } from "./server/agent-image.server";
export { readItemTool } from "./server/agent-item.server";
export { downloadItemPackage } from "./server/item-package.server";
export {
  closeAgentEditsForItems,
  lockItem,
  recordOwnerItemChange,
} from "./server/item-record.server";
export {
  browseActiveItemSummaries,
  itemPreviewAssetId,
} from "./server/item-summary.server";
export { readExportItems } from "./server/export-records.server";
export { toMarkdown } from "./content/markdown";
export { mapContentAssets } from "./content/serialization";
