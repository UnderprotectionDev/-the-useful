import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { ArchiveRestore } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import { rpcQuery } from "@/lib/orpc/query";

export const UnarchiveItemButton = ({
  id,
  refreshing,
}: {
  id: string;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const invalidateLifecycle = useInvalidateItemLifecycle(id);
  const mutation = useMutation(
    rpcQuery.items.unarchive.mutationOptions({
      onSuccess: invalidateLifecycle,
    })
  );
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        disabled={!hydrated || refreshing || mutation.isPending}
        onClick={() => {
          mutation.mutate({ id });
        }}
      >
        <ArchiveRestore aria-hidden="true" />
        {mutation.isPending ? "Unarchiving…" : "Unarchive"}
      </Button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error instanceof ORPCError &&
          (mutation.error.code === "CONFLICT" ||
            mutation.error.code === "NOT_FOUND")
            ? mutation.error.message
            : "Unable to unarchive Item. Try again."}
        </p>
      )}
    </div>
  );
};
