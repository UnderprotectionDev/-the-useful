import { useQueryClient } from "@tanstack/react-query";

import { rpcQuery } from "@/lib/orpc/query";

export const useInvalidateItemLifecycle = (id: string) => {
  const client = useQueryClient();
  return async () => {
    const keys = [
      rpcQuery.items.detail.key({ input: { id } }),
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
