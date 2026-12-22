import { z } from "zod";

// `item` is the Unreviewed agent item shown beside the list.
export const unreviewedSearch = z.object({
  item: z.uuid().optional().catch(undefined),
});
