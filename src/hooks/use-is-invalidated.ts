import { useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";

// A result's isStale also covers age; only the cache state tells whether a
// write invalidated these rows.
export const useIsInvalidated = (queryKey: QueryKey) =>
  useQueryClient().getQueryState(queryKey)?.isInvalidated ?? false;
