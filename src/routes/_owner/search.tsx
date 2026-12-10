import { noop } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { searchParams, hasSearchCriteria } from "@/features/search/params";
import { SearchView } from "@/features/search/public";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/search")({
  validateSearch: searchParams,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient
        .query(rpcQuery.search.origins.queryOptions())
        .catch(noop),
      hasSearchCriteria(deps)
        ? context.queryClient
            .query(
              rpcQuery.search.query.queryOptions({ input: deps, retry: false })
            )
            .catch(noop)
        : Promise.resolve(),
    ]);
  },
  component: SearchView,
});
