import type { AllItemsFilter, ItemOrder } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

// Kept apart from the view so the route loader stays out of the view chunk.
export const allItemsOptions = ({
  type,
  order,
  query,
}: {
  type?: AllItemsFilter;
  order?: ItemOrder;
  query?: string;
}) =>
  rpcQuery.items.allItems.infiniteOptions({
    input: (page: number) => ({
      page,
      type,
      order: order ?? "newest",
      query,
    }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.hasNext ? pages.length : undefined,
  });
