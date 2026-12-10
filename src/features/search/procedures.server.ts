import { itemDetail } from "@/features/items/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { searchLibrary } from "./public.server";
import { searchInput, searchResult } from "./schemas";
import { listSearchOrigins } from "./server/search.server";

export const search = {
  origins: ownerProcedure
    .output(itemDetail.shape.origin.array())
    .handler(async ({ context }) => await listSearchOrigins(context.owner.id)),
  query: ownerProcedure
    .input(searchInput)
    .output(searchResult)
    .handler(
      async ({ context, input }) => await searchLibrary(context.owner.id, input)
    ),
};
