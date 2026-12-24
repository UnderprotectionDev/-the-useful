import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import type { ItemMoveResult } from "@/features/collections/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

const items = (count: number) => `${count} ${count === 1 ? "Item" : "Items"}`;

const reportedCodes = new Set(["NOT_FOUND", "BAD_REQUEST", "CONFLICT"]);

// Missing Items or Collections and validation errors carry their own message.
const failure = (error: unknown, fallback: string) =>
  error instanceof ORPCError && reportedCodes.has(String(error.code))
    ? error.message
    : fallback;

// Errors are reported by each mutation's toast; callers learn whether the
// write happened so they keep or clear the selection.
const attempt = async (write: () => Promise<void>) => {
  try {
    await write();
    return true;
  } catch {
    return false;
  }
};

// Batch Membership, Tag and Lifecycle writes for Items on a Collection page.
// Each write is one atomic server call; the toasts say what changed and offer
// Undo where it can restore the exact previous state.
export const useItemActions = () => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const onError = (fallback: string) => (error: unknown) => {
    toast.add({ title: failure(error, fallback), type: "error" });
    void refreshOutdated(error);
  };

  const undoMove = useMutation(
    rpcQuery.collections.undoMoveItems.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        toast.add({ title: "Move undone", type: "success" });
      },
      onError: onError("Unable to undo the move. Try again."),
    })
  );
  const move = useMutation(
    rpcQuery.collections.moveItems.mutationOptions({
      onError: onError("Unable to move Items. Try again."),
    })
  );
  const undoAdd = useMutation(
    rpcQuery.collections.removeItems.mutationOptions({
      onError: onError("Unable to undo. Try again."),
    })
  );
  const undoTag = useMutation(
    rpcQuery.items.undoAddTags.mutationOptions({
      onSuccess: async ({ ids }) => {
        await invalidate();
        toast.add({
          title: `Tags removed from ${items(ids.length)}`,
          type: "success",
        });
      },
      onError: onError("Unable to undo. Try again."),
    })
  );
  const add = useMutation(
    rpcQuery.collections.addItems.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: onError("Unable to add Items to the Collection. Try again."),
    })
  );
  const tag = useMutation(
    rpcQuery.items.addTags.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: onError("Unable to add Tags. Try again."),
    })
  );
  const restore = useMutation(
    rpcQuery.items.restoreMany.mutationOptions({
      onSuccess: async ({ ids }) => {
        await invalidate(libraryWrites.leaveTrash(ids));
        toast.add({ title: `Restored ${items(ids.length)}`, type: "success" });
      },
      onError: onError("Unable to restore Items. Try again."),
    })
  );
  const trash = useMutation(
    rpcQuery.items.trashMany.mutationOptions({
      onSuccess: async ({ ids }) => {
        await invalidate(libraryWrites.trash(ids));
      },
      onError: onError("Unable to move Items to Trash. Try again."),
    })
  );

  return {
    pending:
      move.isPending ||
      add.isPending ||
      tag.isPending ||
      trash.isPending ||
      undoMove.isPending ||
      undoAdd.isPending ||
      undoTag.isPending ||
      restore.isPending,
    move: async (
      input: {
        itemIds: string[];
        fromCollectionId: string;
        toCollectionId: string;
      },
      targetName: string
    ) =>
      await attempt(async () => {
        const result: ItemMoveResult = await move.mutateAsync(input);
        await invalidate();
        toast.add({
          title: `Moved ${items(input.itemIds.length)} to ${targetName}`,
          type: "success",
          actionProps: {
            children: "Undo",
            "aria-label": `Undo move to ${targetName}`,
            onClick: () => {
              undoMove.mutate(result);
            },
          },
        });
      }),
    add: async (
      input: { itemIds: string[]; collectionId: string },
      targetName: string
    ) =>
      await attempt(async () => {
        const { added } = await add.mutateAsync(input);
        const undo = async () => {
          const { removed } = await undoAdd.mutateAsync({
            itemIds: added,
            collectionId: input.collectionId,
          });
          await invalidate();
          toast.add({
            title: `Removed ${items(removed.length)} from ${targetName}`,
            type: "success",
          });
        };
        const toastId = toast.add({
          title: `Added ${items(input.itemIds.length)} to ${targetName}`,
          type: "success",
          ...(added.length > 0 && {
            actionProps: {
              children: "Undo",
              "aria-label": `Undo add to ${targetName}`,
              onClick: () => {
                toast.close(toastId);
                void attempt(undo);
              },
            },
          }),
        });
      }),
    tag: async (ids: string[], tags: string[]) =>
      await attempt(async () => {
        const { added } = await tag.mutateAsync({ ids, tags });
        const toastId = toast.add({
          title: `Tagged ${items(ids.length)}`,
          description: tags.join(", "),
          type: "success",
          ...(added.length > 0 && {
            actionProps: {
              children: "Undo",
              "aria-label": `Undo Tags on ${items(added.length)}`,
              onClick: () => {
                toast.close(toastId);
                undoTag.mutate({ added });
              },
            },
          }),
        });
      }),
    trash: async (ids: string[]) =>
      await attempt(async () => {
        await trash.mutateAsync({ ids });
        toast.add({
          title: `Moved ${items(ids.length)} to Trash`,
          description: "You can undo this.",
          type: "success",
          actionProps: {
            children: "Undo",
            "aria-label": `Restore ${items(ids.length)} from Trash`,
            onClick: () => {
              restore.mutate({ ids });
            },
          },
        });
      }),
  };
};
