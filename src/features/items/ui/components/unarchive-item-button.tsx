import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { ArchiveRestore } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { rpcQuery } from "@/lib/orpc/query";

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
  const mutation = useUnarchiveItem(id);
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

export const useUnarchiveItem = (id: string) => {
  const invalidateLifecycle = useInvalidateItemLifecycle(id);
  return useMutation(
    rpcQuery.items.unarchive.mutationOptions({
      onSuccess: invalidateLifecycle,
    })
  );
};
