import type { SearchInput } from "@/features/search/schemas";
import { rpcQuery } from "@/lib/orpc/query";

// Keep the loader and observer on the QueryClient's shared freshness policy.
export const searchQueryOptions = (input: SearchInput) =>
  rpcQuery.search.query.queryOptions({ input, retry: false });
