import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useRef } from "react";
import type { RefObject } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { keepPageFocus } from "@/components/layout/route-focus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/components/ui/toast";
import type {
  CollectionSummary,
  CollectionDeletionConsequences,
} from "@/features/collections/schemas";
import { CollectionFolder } from "@/features/collections/ui/components/collection-folder";
import {
  CollectionSheetBody,
  CollectionSheetFooter,
  collectionSheetClass,
} from "@/features/collections/ui/components/collection-sheet";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
} from "@/lib/orpc/use-invalidate-library";

const DeletionOutcomes = ({
  counts,
}: {
  counts: CollectionDeletionConsequences;
}) => {
  const outcomes = [
    [counts.otherCollections, "stay in their other Collections"],
    [counts.inbox, "return to Inbox"],
    [counts.archived, "stay archived"],
    [counts.trashed, "stay in Trash"],
  ] as const;
  return outcomes
    .filter(([count]) => count > 0)
    .map(([count, label]) => (
      <p key={label} className="flex gap-3 text-body-sm text-muted-foreground">
        <strong className="w-8 text-right text-foreground">{count}</strong>{" "}
        {label}
      </p>
    ));
};

const DeletionImpact = ({
  counts,
  childNames,
}: {
  counts: CollectionDeletionConsequences;
  childNames: string[];
}) => (
  <div aria-live="polite" className="divide-y divide-divider rounded-lg border">
    {childNames.length > 0 && (
      <div className="space-y-1.5 p-4">
        <h3 className="text-label font-semibold">Also removed</h3>
        <p className="text-body-sm wrap-anywhere text-muted-foreground">
          {new Intl.ListFormat("en").format(childNames)}
        </p>
      </div>
    )}
    <div className="space-y-2.5 p-4">
      {counts.itemCount === 0 ? (
        <p className="text-body-sm text-muted-foreground">
          No Items in this Collection.
        </p>
      ) : (
        <>
          <h3 className="flex justify-between gap-3 text-body font-semibold">
            Items kept in your Library <span>{counts.itemCount}</span>
          </h3>
          <DeletionOutcomes counts={counts} />
        </>
      )}
    </div>
  </div>
);

export const DeleteCollectionDialog = ({
  current,
  path,
  childNames,
  previews,
  viewingId,
  returnFocus,
  onClose,
}: {
  current: CollectionSummary;
  path: string;
  childNames: string[];
  previews?: string[];
  viewingId: string;
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
}) => {
  const { id, name, parentId } = current;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const client = useQueryClient();
  const invalidate = useInvalidateLibrary();
  const navigate = useNavigate();
  const impact = useQuery(
    rpcQuery.collections.deleteImpact.queryOptions({
      input: { id },
      staleTime: 0,
    })
  );
  const { data: counts } = impact;
  const mutation = useMutation(
    rpcQuery.collections.delete.mutationOptions({
      onError: async (error) => {
        if (error instanceof ORPCError && error.code === "CONFLICT") {
          await impact.refetch();
          await client.invalidateQueries({
            queryKey: rpcQuery.collections.list.key(),
          });
        }
      },
      onSuccess: async () => {
        await client.cancelQueries({ queryKey: rpcQuery.collections.key() });
        await invalidate(libraryWrites.leaveCollection());
        onClose();
        toast.add({
          title: `Deleted ${name}`,
          ...((counts?.itemCount ?? 0) > 0 && {
            description: "Its Items are still in your Library.",
          }),
          type: "success",
        });
        if (viewingId === id) {
          const options = { replace: true, ignoreBlocker: true };
          await navigate(
            parentId === null
              ? { ...options, to: "/" }
              : {
                  ...options,
                  to: "/collections/$collectionId",
                  params: { collectionId: parentId },
                }
          );
        }
        await invalidate();
        // The deleted Collection took its folder and menu along.
        keepPageFocus();
      },
    })
  );
  const { error } = mutation;
  const collectionCount = (counts?.descendantCount ?? 0) + 1;
  const confirmLabel =
    collectionCount === 1
      ? "Delete Collection"
      : `Delete ${collectionCount} Collections`;
  return (
    <AlertDialog
      open
      onOpenChange={(next, details) => {
        if (mutation.isPending) {
          details.cancel();
        } else if (!next) {
          onClose();
        }
      }}
    >
      <AlertDialogContent
        side="right"
        initialFocus={cancelRef}
        finalFocus={returnFocus}
        className={collectionSheetClass}
      >
        <div className="space-y-0.5 p-6 pr-16">
          <AlertDialogTitle>Delete Collection?</AlertDialogTitle>
          <p className="text-body-sm wrap-anywhere text-muted-foreground">
            {path}
          </p>
          <AlertDialogDescription className="sr-only">
            Delete {path}
            {childNames.length > 0 && " and its child Collections"}? Items are
            kept. This cannot be undone.
          </AlertDialogDescription>
          <AlertDialogCancel
            size="icon-sm"
            variant="ghost"
            className="absolute top-6 right-6"
            aria-label="Close"
            disabled={mutation.isPending}
          >
            <X aria-hidden="true" />
          </AlertDialogCancel>
        </div>
        <CollectionSheetBody className="pt-3">
          <div className="flex items-center gap-4">
            <CollectionFolder previews={previews} />
            <div className="min-w-0 wrap-anywhere">
              <h3 className="text-[22px] font-semibold">{name}</h3>
              {counts && counts.descendantCount > 0 && (
                <p className="text-body-sm text-muted-foreground">
                  + {counts.descendantCount} child{" "}
                  {counts.descendantCount === 1 ? "Collection" : "Collections"}
                </p>
              )}
            </div>
          </div>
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
            <DeletionImpact counts={counts} childNames={childNames} />
          )}
          {/* The dialog's description already reads this out. */}
          <p aria-hidden="true" className="text-body-sm text-muted-foreground">
            This cannot be undone.
          </p>
          {mutation.isError && (
            <p role="alert" className="text-sm">
              {error instanceof ORPCError &&
              (error.code === "CONFLICT" || error.code === "NOT_FOUND")
                ? error.message
                : "Unable to delete Collection. Try again."}
            </p>
          )}
        </CollectionSheetBody>
        <CollectionSheetFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive-solid"
            disabled={
              !counts ||
              impact.isFetching ||
              impact.isError ||
              mutation.isPending
            }
            onClick={() => {
              if (counts) {
                mutation.mutate({
                  id,
                  descendantCount: counts.descendantCount,
                  itemCount: counts.itemCount,
                });
              }
            }}
          >
            {mutation.isPending ? "Deleting…" : confirmLabel}
          </AlertDialogAction>
        </CollectionSheetFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
