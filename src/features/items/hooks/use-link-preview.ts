import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useQuery } from "@tanstack/react-query";

import { webUrl } from "@/features/items/content/schema";
import type { LinkMetadata } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

export interface LinkPreview {
  url: string;
  status: "fetching" | "fetched";
  metadata: LinkMetadata;
}

// What a draft's link shows before it is saved. A page that can't be read
// leaves the draft as it was, so the preview never blocks a save.
export const useLinkPreview = (
  url: string | undefined
): LinkPreview | undefined => {
  const [settled] = useDebouncedValue(url, { wait: 400 });
  const valid = url !== undefined && webUrl.safeParse(url).success;
  const { data, isFetching } = useQuery(
    rpcQuery.items.previewLink.queryOptions({
      input: { url: settled ?? "" },
      enabled: valid && settled === url,
      staleTime: Infinity,
      retry: false,
    })
  );
  if (!valid) {
    return undefined;
  }
  if (settled !== url || isFetching) {
    return { url, status: "fetching", metadata: {} };
  }
  return data === undefined || Object.keys(data).length === 0
    ? undefined
    : { url, status: "fetched", metadata: data };
};
