import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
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

export const TrashItemDialog = ({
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
  const navigate = useNavigate();
  const mutation = useMutation(
    rpcQuery.items.trash.mutationOptions({
      onSuccess: async () => {
        await client.invalidateQueries({
          queryKey: rpcQuery.items.detail.key(),
          refetchType: "none",
        });
        const keys = [
          rpcQuery.items.trashed.key(),
          rpcQuery.items.trashedDetail.key(),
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
        await navigate({ to: "/trash" });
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
        <Trash2 aria-hidden="true" />
        Move to Trash
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>Move to Trash</AlertDialogTitle>
          <AlertDialogDescription>
            Move <strong className="wrap-anywhere">{title}</strong> to Trash?
            Its previous Lifecycle, Content, files, Memberships and
            Relationships will be kept. This is not permanent deletion.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error instanceof ORPCError &&
            (mutation.error.code === "CONFLICT" ||
              mutation.error.code === "NOT_FOUND")
              ? mutation.error.message
              : "Unable to move Item to Trash. Try again."}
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
            {mutation.isPending ? "Moving…" : "Move to Trash"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
