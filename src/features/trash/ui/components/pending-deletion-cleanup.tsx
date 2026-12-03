import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { rpcQuery } from "@/lib/orpc/query";

export const PendingDeletionCleanup = () => {
  const hydrated = useHydrated();
  const client = useQueryClient();
  const query = useQuery(rpcQuery.items.pendingDeletionCleanup.queryOptions());
  const retry = useMutation(
    rpcQuery.items.retryDeletionCleanup.mutationOptions({
      onSettled: async () => {
        await client.invalidateQueries({
          queryKey: rpcQuery.items.pendingDeletionCleanup.key(),
        });
      },
    })
  );
  if (query.isError) {
    return (
      <RetryAlert
        message="Unable to check pending file deletion."
        pending={query.isFetching}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (!query.data || query.data.pending === 0) {
    return null;
  }
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <p role="alert">
        Items were permanently deleted, but some unshared files could not yet be
        removed from storage. Retry file cleanup to finish deletion.
      </p>
      <Button
        variant="outline"
        disabled={!hydrated || retry.isPending || query.isFetching}
        onClick={() => {
          retry.mutate();
        }}
      >
        {retry.isPending ? "Removing files…" : "Retry file cleanup"}
      </Button>
      {retry.isError && (
        <p role="alert" className="text-sm text-destructive">
          Unable to complete file cleanup. Try again.
        </p>
      )}
    </div>
  );
};
