import { useQueryClient } from "@tanstack/react-query";

import { rpcQuery } from "@/lib/orpc/query";

export const useInvalidateItemLifecycle = (
  id: string,
  destination: "trash" | "library" = "library"
) => {
  const client = useQueryClient();
  return async () => {
    if (destination === "trash") {
      // Ordinary detail (including inbound Relationship references) is no longer
      // valid. Do not refetch the detail we are navigating away from.
      await client.invalidateQueries({
        queryKey: rpcQuery.items.detail.key(),
        refetchType: "none",
      });
    }
    const keys = [
      ...(destination === "trash"
        ? [rpcQuery.items.trashed.key(), rpcQuery.items.trashedDetail.key()]
        : [rpcQuery.items.detail.key({ input: { id } })]),
      rpcQuery.items.inbox.key(),
      rpcQuery.items.archived.key(),
      rpcQuery.items.relationshipTargets.key(),
      rpcQuery.collections.listItems.key(),
    ];
    await Promise.all(
      keys.map(async (queryKey) => {
        await client.invalidateQueries({ queryKey });
      })
    );
  };
};
