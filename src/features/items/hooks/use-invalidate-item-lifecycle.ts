import { useQueryClient } from "@tanstack/react-query";

import { rpcQuery } from "@/lib/orpc/query";

export const useInvalidateItemLifecycle = (
  id: string,
  destination: "trash" | "library" | "restore" = "library"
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
    if (destination === "restore") {
      // The restored Item is no longer visible from Trash.
      await client.invalidateQueries({
        queryKey: rpcQuery.items.trashedDetail.key({ input: { id } }),
        refetchType: "none",
      });
    }
    const libraryKeys =
      destination === "restore"
        ? [rpcQuery.items.trashed.key(), rpcQuery.items.detail.key()]
        : [rpcQuery.items.detail.key({ input: { id } })];
    const keys = [
      ...(destination === "trash"
        ? [rpcQuery.items.trashed.key(), rpcQuery.items.trashedDetail.key()]
        : libraryKeys),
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
