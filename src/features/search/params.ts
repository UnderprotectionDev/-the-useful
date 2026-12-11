import { z } from "zod";

import { searchInput } from "./schemas";

export const searchModalParams = z.object({
  searchModal: searchInput.optional(),
});

export { searchInput as searchParams } from "./schemas";
