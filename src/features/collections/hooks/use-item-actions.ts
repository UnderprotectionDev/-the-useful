import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";

import { runFromNotice } from "@/components/layout/route-focus";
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
const reported = (error: unknown) =>
  error instanceof ORPCError && reportedCodes.has(String(error.code));
const failure = (error: unknown, fallback: string) =>
  error instanceof Error && reported(error) ? error.message : fallback;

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
  // The toast leaves with its Undo, so it cannot be pressed twice. When the
  // undo fails and may work later, the error offers it again.
  const offerUndo = (
    message: { title: string; description?: string; type: "success" | "error" },
    label: string,
    undo: () => Promise<void>,
    fallback = "Unable to undo. Try again."
  ) => {
    const run = async () => {
      try {
        await undo();
      } catch (error) {
        const title = failure(error, fallback);
        if (reported(error)) {
          toast.add({ title, type: "error" });
        } else {
          offerUndo({ title, type: "error" }, label, undo, fallback);
        }
        void refreshOutdated(error);
      }
    };
    const toastId = toast.add({
      ...message,
      actionProps: {
        children: "Undo",
        "aria-label": label,
        onClick: ({ currentTarget }) => {
          runFromNotice(currentTarget, run);
          toast.close(toastId);
        },
      },
    });
  };

  const undoMove = useMutation(
    rpcQuery.collections.undoMoveItems.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        toast.add({ title: "Move undone", type: "success" });
      },
    })
  );
  const move = useMutation(
    rpcQuery.collections.moveItems.mutationOptions({
      onError: onError("Unable to move Items. Try again."),
    })
  );
  const undoAdd = useMutation(
    rpcQuery.collections.removeItems.mutationOptions()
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
        offerUndo(
          {
            title: `Moved ${items(input.itemIds.length)} to ${targetName}`,
            type: "success",
          },
          `Undo move to ${targetName}`,
          async () => {
            await undoMove.mutateAsync(result);
          },
          "Unable to undo the move. Try again."
        );
      }),
    add: async (
      input: { itemIds: string[]; collectionId: string },
      targetName: string
    ) =>
      await attempt(async () => {
        const { added } = await add.mutateAsync(input);
        const title = `Added ${items(input.itemIds.length)} to ${targetName}`;
        if (added.length === 0) {
          toast.add({ title, type: "success" });
          return;
        }
        offerUndo(
          { title, type: "success" },
          `Undo add to ${targetName}`,
          async () => {
            const { removed } = await undoAdd.mutateAsync({
              itemIds: added,
              collectionId: input.collectionId,
            });
            await invalidate();
            toast.add({
              title: `Removed ${items(removed.length)} from ${targetName}`,
              type: "success",
            });
          }
        );
      }),
    tag: async (ids: string[], tags: string[]) =>
      await attempt(async () => {
        const { added } = await tag.mutateAsync({ ids, tags });
        const message = {
          title: `Tagged ${items(ids.length)}`,
          description: tags.join(", "),
          type: "success",
        } as const;
        if (added.length === 0) {
          toast.add(message);
          return;
        }
        offerUndo(message, `Undo Tags on ${items(added.length)}`, async () => {
          await undoTag.mutateAsync({ added });
        });
      }),
    // `title` names the Item when only one goes.
    trash: async (ids: string[], title?: string) =>
      await attempt(async () => {
        await trash.mutateAsync({ ids });
        offerUndo(
          {
            title: `Moved ${items(ids.length)} to Trash`,
            description: title ?? "You can undo this.",
            type: "success",
          },
          `Undo moving ${items(ids.length)} to Trash`,
          async () => {
            await restore.mutateAsync({ ids });
          },
          "Unable to restore Items. Try again."
        );
      }),
  };
};
