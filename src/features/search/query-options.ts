import type { SearchInput } from "@/features/search/schemas";
import { rpcQuery } from "@/lib/orpc/query";

// Use the QueryClient's shared freshness policy; the modal hides invalidated rows during refresh.
export const searchQueryOptions = (input: SearchInput) =>
  rpcQuery.search.query.queryOptions({ input, retry: false });
