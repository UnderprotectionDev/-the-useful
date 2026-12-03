import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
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
import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import { rpcQuery } from "@/lib/orpc/query";

export const PermanentDeleteDialog = ({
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
  const invalidate = useInvalidateItemLifecycle(id, "deleted");
  const navigate = useNavigate();
  const mutation = useMutation(
    rpcQuery.items.deletePermanently.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        setOpen(false);
        await navigate({ to: "/trash", replace: true });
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
        className={buttonVariants({ variant: "destructive" })}
        disabled={!hydrated || refreshing}
      >
        <Trash2 aria-hidden="true" />
        Delete permanently
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete permanently</AlertDialogTitle>
          <AlertDialogDescription>
            Permanently delete{" "}
            <strong className="wrap-anywhere">{title}</strong>? Its Content,
            Memberships, Relationships and unshared files will be removed. Files
            used by other Items will be kept. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error instanceof ORPCError &&
            (mutation.error.code === "CONFLICT" ||
              mutation.error.code === "NOT_FOUND")
              ? mutation.error.message
              : "Unable to delete Item permanently. Try again."}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() => {
              mutation.mutate({ id, confirmed: true });
            }}
          >
            {mutation.isPending ? "Deleting…" : "Delete permanently"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
