import { useMutation } from "@tanstack/react-query";

import { runFromNotice } from "@/components/layout/route-focus";
import { toast } from "@/components/ui/toast";
import type { ItemDetail } from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

export const useRemoveRelationship = ({
  sourceItemId,
  targetItemId,
  type,
  origin,
  otherItem,
}: ItemDetail["relationships"][number]) => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const edge = { sourceItemId, targetItemId, type };
  const onError = (fallback: string) => (error: unknown) => {
    toast.add({ title: lifecycleErrorMessage(error, fallback), type: "error" });
    void refreshOutdated(error);
  };
  const restore = useMutation(
    rpcQuery.items.addRelationship.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: onError("Unable to restore the Relationship. Try again."),
    })
  );
  const removal = useMutation(
    rpcQuery.items.removeRelationship.mutationOptions({
      onSuccess: async ({ removed }) => {
        // The owner adding it back would claim a Relationship an Agent added.
        const undoable = removed && origin === "user";
        const toastId = toast.add({
          title: "Relationship removed",
          description: otherItem.title,
          type: "success",
          ...(undoable && {
            actionProps: {
              children: "Undo",
              "aria-label": "Undo removing Relationship",
              onClick: ({ currentTarget }) => {
                runFromNotice(currentTarget, async () => {
                  await restore.mutateAsync(edge);
                });
                toast.close(toastId);
              },
            },
          }),
        });
        await invalidate();
      },
      onError: onError("Unable to remove the Relationship. Try again."),
    })
  );
  return {
    pending: removal.isPending,
    remove: () => {
      removal.mutate(edge);
    },
  };
};
