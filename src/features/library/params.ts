import { z } from "zod";

import {
  allItemsFilter,
  allItemsQuery,
  itemOrder,
} from "@/features/items/schemas";

// `type`, `order` and `query` choose the All Items list; `item` opens one Item over it.
export const allItemsSearch = z.object({
  type: allItemsFilter.optional().catch(undefined),
  order: itemOrder.optional().catch(undefined),
  query: allItemsQuery.optional().catch(undefined),
  item: z.uuid().optional().catch(undefined),
});
