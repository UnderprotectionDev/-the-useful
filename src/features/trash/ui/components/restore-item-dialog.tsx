import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { ArchiveRestore } from "lucide-react";
import { useRef, useState } from "react";
import type { z } from "zod";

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
import { useInvalidateItemLifecycle } from "@/features/items/public";
import type { trashedItemDetail } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

export const RestoreItemDialog = ({
  detail,
  refreshing,
}: {
  detail: z.infer<typeof trashedItemDetail>;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const { id, title, previousLifecycle, memberships } = detail;
  const activeDestination =
    memberships.length === 0 ? "Inbox" : "its current Memberships";
  const destination =
    previousLifecycle === "archived" ? "Archive" : activeDestination;
  const invalidate = useInvalidateItemLifecycle(id, "restore");
  const navigate = useNavigate();
  const mutation = useMutation(
    rpcQuery.items.restore.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        setOpen(false);
        await navigate({
          to: "/items/$itemId",
          params: { itemId: id },
          replace: true,
        });
      },
    })
  );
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
        className={buttonVariants({ variant: "outline" })}
        disabled={!hydrated || refreshing}
      >
        <ArchiveRestore aria-hidden="true" />
        Restore
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>Restore Item</AlertDialogTitle>
          <AlertDialogDescription>
            Restore <strong className="wrap-anywhere">{title}</strong> to{" "}
            {previousLifecycle === "active" ? "Active" : "Archived"}? It will
            return to {destination}. Content, files and surviving Relationships
            will be preserved.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1 text-sm">
          <p className="font-medium">Current Memberships</p>
          {memberships.length === 0 ? (
            <p className="text-muted-foreground">No Memberships.</p>
          ) : (
            <ul className="max-h-40 list-inside list-disc overflow-y-auto wrap-anywhere">
              {memberships.map(({ collectionId, path }) => (
                <li key={collectionId}>{path}</li>
              ))}
            </ul>
          )}
        </div>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error instanceof ORPCError &&
            (mutation.error.code === "CONFLICT" ||
              mutation.error.code === "NOT_FOUND")
              ? mutation.error.message
              : "Unable to restore Item. Try again."}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending || refreshing}
            onClick={() => {
              mutation.mutate({ id });
            }}
          >
            {mutation.isPending ? "Restoring…" : "Restore"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
