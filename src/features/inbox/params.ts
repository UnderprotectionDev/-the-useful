import { z } from "zod";

// `item` is the Inbox Item shown beside the list; `open` opens it in the
// modal over the Inbox.
export const inboxSearch = z.object({
  item: z.uuid().optional().catch(undefined),
  open: z.boolean().optional().catch(undefined),
});
