import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { toast } from "@/components/ui/toast";
import type { ItemDetail } from "@/features/items/schemas";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

import { useLifecycleUndo } from "./use-lifecycle-undo";

// Moves the Item whose page is open to Trash, then leaves that page.
export const useTrashItem = ({
  id,
  title,
  createdAt,
  itemType,
  validity,
  lifecycle,
}: ItemDetail) => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  const navigate = useNavigate();
  const archived = lifecycle === "archived";
  const notify = useLifecycleUndo(
    id,
    title,
    "trash",
    archived ? "archived" : "active",
    archived ? undefined : { id, title, createdAt, itemType, validity }
  );
  return useMutation(
    rpcQuery.items.trash.mutationOptions({
      onSuccess: async (data) => {
        await invalidate(libraryWrites.trash([id]));
        await navigate({
          to: archived ? "/trash" : "/all-items",
          replace: true,
        });
        notify(data);
      },
      onError: (error) => {
        toast.add({
          title: lifecycleErrorMessage(
            error,
            "Unable to move Item to Trash. Try again."
          ),
          type: "error",
        });
        void refreshOutdated(error);
      },
    })
  );
};
