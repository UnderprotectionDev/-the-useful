import { itemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { applyHistoryFilters, webSearchInput, searchResult } from "./schemas";
import { listSearchOrigins, searchLibrary } from "./server/search.server";

export { searchLibraryTool } from "./server/agent-search.server";

export const search = {
  origins: ownerProcedure
    .output(itemDetail.shape.origin.array())
    .handler(async ({ context }) => await listSearchOrigins(context.owner.id)),
  query: ownerProcedure
    .input(webSearchInput)
    .output(searchResult)
    .handler(
      async ({ context, input }) =>
        await searchLibrary(context.owner.id, applyHistoryFilters(input))
    ),
};
