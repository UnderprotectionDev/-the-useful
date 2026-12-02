import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { membershipQueryKeys } from "@/features/collections/membership-queries";
import { rpcQuery } from "@/lib/orpc/query";

export const DeleteCollectionDialog = ({
  id,
  path,
}: {
  id: string;
  path: string;
}) => {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const client = useQueryClient();
  const navigate = useNavigate();
  const impact = useQuery({
    ...rpcQuery.collections.deleteImpact.queryOptions({ input: { id } }),
    enabled: open,
    staleTime: 0,
  });
  const mutation = useMutation(
    rpcQuery.collections.delete.mutationOptions({
      onError: async (error) => {
        if (error instanceof ORPCError && error.code === "CONFLICT") {
          await impact.refetch();
        }
      },
      onSuccess: async () => {
        // Cancel pre-delete reads and mark their caches stale without
        // refetching the deleted route. The next route loads fresh data.
        const keys = [rpcQuery.collections.key(), ...membershipQueryKeys()];
        await Promise.all(
          keys.map(async (queryKey) => {
            await client.cancelQueries({ queryKey });
            await client.invalidateQueries({ queryKey, refetchType: "none" });
          })
        );
        // Any unsaved guidance belongs to the now-deleted Collection.
        await navigate({ to: "/", replace: true, ignoreBlocker: true });
      },
    })
  );
  const { data: counts } = impact;
  const { error } = mutation;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next, details) => {
        if (mutation.isPending) {
          details.cancel();
          return;
        }
        if (next) {
          mutation.reset();
        }
        setOpen(next);
      }}
    >
      <AlertDialogTrigger
        className={buttonVariants({
          variant: "ghost",
          className:
            "ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive",
        })}
        disabled={!hydrated}
      >
        <Trash2 aria-hidden="true" />
        Delete Collection
      </AlertDialogTrigger>
      <AlertDialogContent
        initialFocus={cancelRef}
        className="max-h-[90vh] overflow-y-auto"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Collection</AlertDialogTitle>
          <AlertDialogDescription>
            Delete <strong className="break-words">{path}</strong> and its
            descendant Collections? Their Memberships will be removed. Items are
            kept, including their Content and other Memberships. Active Items
            without Memberships return to Inbox. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {impact.isFetching && <output>Loading deletion impact…</output>}
        {impact.isError && (
          <RetryAlert
            message="Unable to load deletion impact."
            onRetry={() => {
              void impact.refetch();
            }}
          />
        )}
        {counts && !impact.isError && (
          <div aria-live="polite" className="space-y-1 text-sm">
            <p>
              {counts.descendantCount} descendant{" "}
              {counts.descendantCount === 1 ? "Collection" : "Collections"}
            </p>
            <p>
              {counts.itemCount} affected{" "}
              {counts.itemCount === 1 ? "Item" : "Items"}
            </p>
          </div>
        )}
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {error instanceof ORPCError &&
            (error.code === "CONFLICT" || error.code === "NOT_FOUND")
              ? error.message
              : "Unable to delete Collection. Try again."}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={
              !counts ||
              impact.isFetching ||
              impact.isError ||
              mutation.isPending
            }
            onClick={() => {
              if (counts) {
                mutation.mutate({ id, ...counts });
              }
            }}
          >
            {mutation.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
