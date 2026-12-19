import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";

import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import type { ItemDetail, UpdateItemInput } from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";

// Small owner updates from the Inspectors (Stance, Maturity, Tags, alt text).
export const useItemUpdate = (detail: Pick<ItemDetail, "id" | "revision">) => {
  const refresh = useInvalidateItemLifecycle(detail.id);
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: refresh,
      onError: async (error) => {
        if (
          error instanceof ORPCError &&
          (error.code === "CONFLICT" || error.code === "NOT_FOUND")
        ) {
          await refresh();
        }
      },
    })
  );
  return {
    pending: mutation.isPending,
    error: mutation.isError
      ? lifecycleErrorMessage(mutation.error, "Unable to save. Try again.")
      : undefined,
    update: (
      patch: Omit<UpdateItemInput, "id" | "revision">,
      options?: { onSuccess?: () => void; onError?: () => void }
    ) => {
      mutation.mutate(
        { id: detail.id, revision: detail.revision, ...patch },
        options
      );
    },
  };
};
