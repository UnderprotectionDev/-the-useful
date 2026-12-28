import { useMutation } from "@tanstack/react-query";

import { runFromNotice } from "@/components/layout/route-focus";
import { toast } from "@/components/ui/toast";
import type { ItemDetail } from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";
import { useInvalidateLibrary } from "@/lib/orpc/use-invalidate-library";

import { useItemUpdate } from "./use-item-update";

// The Tags of one Item, with removal that can be undone.
export const useTagUpdate = (
  detail: Pick<ItemDetail, "id" | "revision" | "tags">
) => {
  const update = useItemUpdate(detail);
  const invalidate = useInvalidateLibrary();
  const restore = useMutation(
    rpcQuery.items.addTags.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: (error) => {
        toast.add({
          title: lifecycleErrorMessage(
            error,
            "Unable to restore the Tag. Try again."
          ),
          type: "error",
        });
      },
    })
  );
  return {
    ...update,
    removeTag: (
      tag: string,
      options?: { onError?: (error: unknown) => void }
    ) => {
      update.update(
        { tags: detail.tags.filter((entry) => entry !== tag) },
        {
          ...options,
          onSuccess: () => {
            const toastId = toast.add({
              title: `Removed Tag ${tag}`,
              type: "success",
              actionProps: {
                children: "Undo",
                "aria-label": `Undo removing Tag ${tag}`,
                onClick: ({ currentTarget }) => {
                  runFromNotice(
                    currentTarget,
                    async () =>
                      await restore.mutateAsync({
                        ids: [detail.id],
                        tags: [tag],
                      })
                  );
                  toast.close(toastId);
                },
              },
            });
          },
        }
      );
    },
  };
};
