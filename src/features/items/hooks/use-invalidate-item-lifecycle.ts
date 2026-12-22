import { useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";

import { rpcQuery } from "@/lib/orpc/query";

type Destination = "trash" | "library" | "restore" | "deleted";

interface LifecycleQueries {
  // Cached entries from an earlier visit that must not be shown again.
  removed?: QueryKey[];
  // Queries for a page we are leaving; mark them stale without refetching.
  stale?: QueryKey[];
  refreshed: QueryKey[];
}

const lifecycleQueries = (
  id: string
): Record<Destination, LifecycleQueries> => ({
  library: { refreshed: [rpcQuery.items.detail.key({ input: { id } })] },
  trash: {
    // A Trashed detail cached before an earlier Restore holds an outdated
    // previous Lifecycle.
    removed: [rpcQuery.items.trashedDetail.key({ input: { id } })],
    // Ordinary detail (including inbound Relationship references) is no
    // longer valid.
    stale: [rpcQuery.items.detail.key()],
    refreshed: [
      rpcQuery.items.trashed.key(),
      rpcQuery.items.trashedDetail.key(),
    ],
  },
  restore: {
    stale: [rpcQuery.items.trashedDetail.key({ input: { id } })],
    refreshed: [rpcQuery.items.trashed.key(), rpcQuery.items.detail.key()],
  },
  deleted: {
    // Permanent deletion also removes its Relationship references from every
    // other Trashed Item.
    stale: [rpcQuery.items.detail.key(), rpcQuery.items.trashedDetail.key()],
    refreshed: [
      rpcQuery.items.trashed.key(),
      rpcQuery.items.pendingDeletionCleanup.key(),
      rpcQuery.collections.deleteImpact.key(),
    ],
  },
});

export const useInvalidateItemLifecycle = (
  id: string,
  destination: Destination = "library"
) => {
  const client = useQueryClient();
  return async () => {
    const {
      removed = [],
      stale = [],
      refreshed,
    } = lifecycleQueries(id)[destination];
    for (const queryKey of removed) {
      client.removeQueries({ queryKey });
    }
    await Promise.all(
      stale.map(async (queryKey) => {
        await client.invalidateQueries({ queryKey, refetchType: "none" });
      })
    );
    await Promise.all(
      [
        ...refreshed,
        rpcQuery.items.inbox.key(),
        rpcQuery.library.home.key(),
        rpcQuery.items.allItems.key(),
        rpcQuery.items.review.key(),
        rpcQuery.items.archived.key(),
        rpcQuery.items.listOpen.key(),
        rpcQuery.items.listPinned.key(),
        rpcQuery.items.relationshipTargets.key(),
        rpcQuery.collections.listItems.key(),
        rpcQuery.search.key(),
      ].map(async (queryKey) => {
        await client.invalidateQueries({ queryKey });
      })
    );
  };
};
