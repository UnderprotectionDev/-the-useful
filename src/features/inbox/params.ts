import { z } from "zod";

// `item` opens that Inbox Item in the modal over the list.
export const inboxSearch = z.object({
  item: z.uuid().optional().catch(undefined),
});
