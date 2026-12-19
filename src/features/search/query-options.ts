import type { WebSearchInput } from "@/features/search/schemas";
import { rpcQuery } from "@/lib/orpc/query";

// Use the QueryClient's shared freshness policy; Search hides invalidated rows during refresh.
export const searchQueryOptions = (input: WebSearchInput) =>
  rpcQuery.search.query.queryOptions({ input, retry: false });
