import { useMutation } from "@tanstack/react-query";

import type { ItemDetail, UpdateItemInput } from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

// Small owner updates from the Inspectors (Stance, Maturity, Tags, alt text).
export const useItemUpdate = (detail: Pick<ItemDetail, "id" | "revision">) => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: refreshOutdated,
    })
  );
  return {
    pending: mutation.isPending,
    error: mutation.isError
      ? lifecycleErrorMessage(mutation.error, "Unable to save. Try again.")
      : undefined,
    update: (
      patch: Omit<UpdateItemInput, "id" | "revision">,
      options?: { onSuccess?: () => void; onError?: (error: unknown) => void }
    ) => {
      // Unlike mutate, reports back also after the control has left the page.
      const save = async () => {
        try {
          await mutation.mutateAsync({
            id: detail.id,
            revision: detail.revision,
            ...patch,
          });
        } catch (error) {
          options?.onError?.(error);
          return;
        }
        options?.onSuccess?.();
      };
      void save();
    },
  };
};
