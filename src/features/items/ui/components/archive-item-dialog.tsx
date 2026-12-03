import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { useRef, useState } from "react";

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
import { rpcQuery } from "@/lib/orpc/query";

export const ArchiveItemDialog = ({
  id,
  title,
  refreshing,
}: {
  id: string;
  title: string;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const client = useQueryClient();
  const mutation = useMutation(
    rpcQuery.items.archive.mutationOptions({
      onSuccess: async () => {
        const keys = [
          rpcQuery.items.detail.key({ input: { id } }),
          rpcQuery.items.inbox.key(),
          rpcQuery.items.archived.key(),
          rpcQuery.items.relationshipTargets.key(),
          rpcQuery.collections.listItems.key(),
        ];
        await Promise.all(
          keys.map(async (queryKey) => {
            await client.invalidateQueries({ queryKey });
          })
        );
        setOpen(false);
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
        <Archive aria-hidden="true" />
        Archive
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive Item</AlertDialogTitle>
          <AlertDialogDescription>
            Archive <strong className="wrap-anywhere">{title}</strong>? It will
            no longer appear in Collections or Inbox, but its Content, files,
            Memberships and Relationships will remain available in Archive.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error instanceof ORPCError &&
            (mutation.error.code === "CONFLICT" ||
              mutation.error.code === "NOT_FOUND")
              ? mutation.error.message
              : "Unable to archive Item. Try again."}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            onClick={() => {
              mutation.mutate({ id });
            }}
          >
            {mutation.isPending ? "Archiving…" : "Archive"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
