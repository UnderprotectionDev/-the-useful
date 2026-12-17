import { z } from "zod";

import { searchInput } from "./schemas";

// `searchItem` opens one result in the Item modal over the Search results.
export const searchModalParams = z.object({
  searchModal: searchInput.optional(),
  searchItem: z.uuid().optional().catch(undefined),
});

export { searchInput as searchParams } from "./schemas";
