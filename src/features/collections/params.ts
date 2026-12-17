import { z } from "zod";

import { collectionId } from "@/features/collections/schemas";

export const collectionParams = z.object({ collectionId });

const browsePage = z.int().min(0).max(1_000_000);

// `item` opens that Item over the Collection; `page` is the browse page it
// sits on, so the modal and grid share one position after refresh or back.
export const collectionSearch = z.object({
  page: browsePage.optional().catch(undefined),
  item: z.uuid().optional().catch(undefined),
});

// An Item page reached from a Collection keeps its place in that Collection.
export const collectionItemOriginSearch = z.object({
  from: collectionId.optional().catch(undefined),
  fromPage: browsePage.optional().catch(undefined),
});
