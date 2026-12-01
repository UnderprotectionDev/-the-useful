import { items as capture } from "./server/capture.server";
import { detail } from "./server/detail.server";

export const items = { ...capture, detail };
