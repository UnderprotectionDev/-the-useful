import type {
  WorkbenchFilter,
  WorkbenchPosition,
} from "@/features/items/schemas";
import { cursorPages } from "@/lib/orpc/pages";
import { rpcQuery } from "@/lib/orpc/query";

// Kept apart from the view so the route loader stays out of the view chunk.
export const inboxOptions = ({
  origin,
  order = "oldest",
}: WorkbenchFilter = {}) =>
  rpcQuery.items.inbox.infiniteOptions({
    input: (after: WorkbenchPosition | undefined) => ({ after, origin, order }),
    ...cursorPages,
  });
