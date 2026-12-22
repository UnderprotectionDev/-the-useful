import type {
  WorkbenchFilter,
  WorkbenchPosition,
} from "@/features/items/schemas";
import { cursorPages, zeroBasedPages } from "@/lib/orpc/pages";
import { rpcQuery } from "@/lib/orpc/query";

// Kept apart from the views so the route loaders stay out of the view chunks.
export const archivedOptions = () =>
  rpcQuery.items.archived.infiniteOptions({
    input: (page: number) => ({ page }),
    ...zeroBasedPages,
  });

export const unreviewedOptions = ({
  origin,
  order = "oldest",
}: WorkbenchFilter = {}) =>
  rpcQuery.items.review.list.infiniteOptions({
    input: (after: WorkbenchPosition | undefined) => ({ after, origin, order }),
    ...cursorPages,
  });
