import { mcp } from "@orpc/mcp";

import {
  applyHistoryFilters,
  hasSearchCriteria,
  searchInput,
  searchResult,
} from "@/features/search/schemas";
import { agentReadProcedure } from "@/server/access/agent-procedure.server";

import { searchLibrary } from "./search.server";

const agentSearchResult = searchResult.pick({ hasNext: true }).extend({
  collections: searchResult.shape.collections.element
    .pick({ collectionId: true, path: true, name: true, description: true })
    .array(),
  items: searchResult.shape.items.element
    .pick({
      id: true,
      title: true,
      itemType: true,
      description: true,
      summary: true,
      lifecycle: true,
      validity: true,
      stance: true,
      origin: true,
      maturity: true,
      memberships: true,
    })
    .array(),
});

export const searchLibraryTool = agentReadProcedure
  .meta(
    mcp.tool({
      description:
        "Search the Library by task or keyword for short Item and Collection results with selectable IDs. To search a Collection and its descendants, pass collectionId. Set directOnly for direct Item Memberships. Include Archived or Deprecated Items with includeArchived or includeDeprecated, or explicitly filter with lifecycle archived or validity deprecated. Returns up to 24 Items and 24 Collections per page. Start at page 0 and increment page while hasNext is true. A query, an Item filter or a history switch is required; use open_collection to browse a Collection. Use only when explicitly requested by the user.",
      annotations: { readOnlyHint: true },
    })
  )
  .input(
    searchInput
      .strict()
      .refine(
        hasSearchCriteria,
        "Provide a query, an Item filter or a history switch."
      )
  )
  .output(agentSearchResult)
  .handler(
    async ({ context, input }) =>
      await searchLibrary(context.ownerId, applyHistoryFilters(input))
  );
