import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { toast } from "@/components/ui/toast";
import { previousLifecycleLabels } from "@/features/items/schemas";
import type {
  MovedItemNotice,
  PreviousLifecycle,
} from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";

import { useInvalidateItemLifecycle } from "./use-invalidate-item-lifecycle";

export const useLifecycleUndo = (
  id: string,
  title: string,
  action: "archive" | "trash",
  previous: PreviousLifecycle,
  movedItem?: MovedItemNotice
) => {
  const archived = action === "archive";
  const router = useRouter();
  const invalidate = useInvalidateItemLifecycle(
    id,
    archived ? "library" : "restore"
  );
  const undo = useMutation({
    ...(archived
      ? rpcQuery.items.unarchive.mutationOptions()
      : rpcQuery.items.restore.mutationOptions()),
    onSuccess: async () => {
      await invalidate();
      if (!archived && router.state.location.pathname === `/trash/${id}`) {
        await router.navigate({
          to: "/items/$itemId",
          params: { itemId: id },
          replace: true,
        });
      }
      toast.add({
        title: archived ? "Item unarchived" : "Item restored",
        description: title,
      });
    },
    onError: (error) => {
      toast.add({
        title: lifecycleErrorMessage(
          error,
          "Unable to undo the action. Try again."
        ),
        type: "error",
      });
    },
  });
  return ({ revision }: { revision: number }) => {
    const toastId = toast.add({
      title: archived ? "Item archived" : "Moved to Trash",
      description: `${title}\n${archived ? "Available in History search." : `Restore returns it as ${previousLifecycleLabels[previous]}.`}`,
      type: archived ? "archive" : "trash",
      ...(movedItem === undefined ? {} : { data: { movedItem } }),
      actionProps: {
        children: "Undo",
        onClick: () => {
          toast.close(toastId);
          undo.mutate({ id, expectedRevision: revision });
        },
      },
    });
  };
};
