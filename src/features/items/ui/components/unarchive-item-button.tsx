import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { ArchiveRestore } from "lucide-react";

import { Button } from "@/components/ui/button";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";
import {
  useInvalidateLibrary,
  useRefreshOutdated,
} from "@/lib/orpc/use-invalidate-library";

export const UnarchiveItemButton = ({
  id,
  refreshing,
  compact = false,
}: {
  id: string;
  refreshing: boolean;
  compact?: boolean;
}) => {
  const hydrated = useHydrated();
  const mutation = useUnarchiveItem();
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        size={compact ? "sm" : "default"}
        disabled={!hydrated || refreshing || mutation.isPending}
        onClick={() => {
          mutation.mutate({ id });
        }}
      >
        <ArchiveRestore aria-hidden="true" />
        {mutation.isPending ? "Unarchiving…" : "Unarchive"}
      </Button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-foreground">
          {lifecycleErrorMessage(
            mutation.error,
            "Unable to unarchive Item. Try again."
          )}
        </p>
      )}
    </div>
  );
};

export const useUnarchiveItem = () => {
  const invalidate = useInvalidateLibrary();
  const refreshOutdated = useRefreshOutdated();
  return useMutation(
    rpcQuery.items.unarchive.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      // Not awaited: the explanation shows while the screen catches up.
      onError: (error) => {
        void refreshOutdated(error);
      },
    })
  );
};
