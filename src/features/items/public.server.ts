import { items as captureProcedures } from "./server/capture.server";
import { detail } from "./server/detail.server";

export const items = { ...captureProcedures, detail };
