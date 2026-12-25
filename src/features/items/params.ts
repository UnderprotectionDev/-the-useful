import { z } from "zod";

import { collectionItemOriginSearch } from "@/features/collections/params";

// `item` is the Unreviewed agent item shown beside the list.
export const unreviewedSearch = z.object({
  item: z.uuid().optional().catch(undefined),
});

// `edit` opens the Item page in Edit once; the page then drops it.
export const itemPageSearch = collectionItemOriginSearch.extend({
  edit: z.boolean().optional().catch(undefined),
  // The stored image open in the image viewer.
  image: z.uuid().optional().catch(undefined),
});
