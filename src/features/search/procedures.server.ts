import { itemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { applyHistoryFilters, webSearchInput, searchResult } from "./schemas";
import { suggestQuery } from "./server/search-suggestion.server";
import { listSearchOrigins, searchLibrary } from "./server/search.server";

export { searchLibraryTool } from "./server/agent-search.server";

export const search = {
  origins: ownerProcedure
    .output(itemDetail.shape.origin.array())
    .handler(async ({ context }) => await listSearchOrigins(context.owner.id)),
  query: ownerProcedure
    .input(webSearchInput)
    .output(searchResult)
    .handler(async ({ context, input }) => {
      const criteria = applyHistoryFilters(input);
      const result = await searchLibrary(context.owner.id, criteria);
      return criteria.query === "" ||
        criteria.page > 0 ||
        result.items.length + result.collections.length > 0
        ? result
        : {
            ...result,
            suggestion: await suggestQuery(context.owner.id, criteria),
          };
    }),
};
