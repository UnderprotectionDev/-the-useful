import { z } from "zod";

import { allItemsFilter, itemOrder } from "@/features/items/schemas";

// `type` and `order` choose the All Items list; `item` opens one Item over it.
export const allItemsSearch = z.object({
  type: allItemsFilter.optional().catch(undefined),
  order: itemOrder.optional().catch(undefined),
  item: z.uuid().optional().catch(undefined),
});
