import { items as captureProcedures } from "./server/capture.server";
import { detail } from "./server/detail.server";
import { inbox } from "./server/inbox.server";

export const items = { ...captureProcedures, detail, inbox };
