import { items as captureProcedures } from "./server/capture.server";
import { detail } from "./server/detail.server";
import { inbox } from "./server/inbox.server";
import {
  addRelationship,
  relationshipTargets,
} from "./server/relationships.server";
import { update } from "./server/update.server";

export const items = {
  update,
  ...captureProcedures,
  detail,
  inbox,
  addRelationship,
  relationshipTargets,
};

export { lockItem, touchItem } from "./server/item-record.server";
export { listActiveItemSummaries } from "./server/item-summary.server";
