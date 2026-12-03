import { useQueryClient } from "@tanstack/react-query";

import { rpcQuery } from "@/lib/orpc/query";

export const useInvalidateItemLifecycle = (
  id: string,
  destination: "trash" | "library" | "restore" | "deleted" = "library"
) => {
  const client = useQueryClient();
  return async () => {
    if (destination === "trash" || destination === "deleted") {
      // Ordinary detail (including inbound Relationship references) is no longer
      // valid. Do not refetch the detail we are navigating away from.
      await client.invalidateQueries({
        queryKey: rpcQuery.items.detail.key(),
        refetchType: "none",
      });
    }
    if (destination === "restore" || destination === "deleted") {
      // The Item no longer exists in Trash. Permanent deletion also removes
      // its Relationship references from every other Trashed Item.
      await client.invalidateQueries({
        queryKey:
          destination === "restore"
            ? rpcQuery.items.trashedDetail.key({ input: { id } })
            : rpcQuery.items.trashedDetail.key(),
        refetchType: "none",
      });
    }
    const keys = [
      ...(destination === "library"
        ? [rpcQuery.items.detail.key({ input: { id } })]
        : [rpcQuery.items.trashed.key()]),
      ...(destination === "restore" ? [rpcQuery.items.detail.key()] : []),
      ...(destination === "trash" ? [rpcQuery.items.trashedDetail.key()] : []),
      ...(destination === "deleted"
        ? [
            rpcQuery.items.pendingDeletionCleanup.key(),
            rpcQuery.collections.deleteImpact.key(),
          ]
        : []),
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
