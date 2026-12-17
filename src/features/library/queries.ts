import type { AllItemsFilter, ItemOrder } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

// Kept apart from the view so the route loader stays out of the view chunk.
export const allItemsOptions = ({
  type,
  order,
}: {
  type?: AllItemsFilter;
  order?: ItemOrder;
}) =>
  rpcQuery.items.allItems.infiniteOptions({
    input: (page: number) => ({ page, type, order: order ?? "newest" }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.hasNext ? pages.length : undefined,
  });
