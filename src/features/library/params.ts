import { z } from "zod";

import {
  allItemsFilter,
  allItemsQuery,
  itemOrder,
} from "@/features/items/schemas";
import { untypedUrlText } from "@/lib/url-text";

// `type`, `order` and `query` choose the All Items list; `item` opens one Item over it.
export const allItemsSearch = z.object({
  type: allItemsFilter.optional().catch(undefined),
  order: itemOrder.optional().catch(undefined),
  query: z.union([allItemsQuery, untypedUrlText]).optional().catch(undefined),
  item: z.uuid().optional().catch(undefined),
});
