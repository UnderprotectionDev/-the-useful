import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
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
import { Button } from "@/components/ui/button";
import type { AgentConnection } from "@/features/agent-access/schemas";
import { rpcQuery } from "@/lib/orpc/query";

export const RevokeConnectionDialog = ({
  connection,
  label = "Revoke connection",
  disabled = false,
}: {
  connection: AgentConnection;
  label?: string;
  disabled?: boolean;
}) => {
  const hydrated = useHydrated();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const mutation = useMutation(
    rpcQuery.agentAccess.revoke.mutationOptions({
      onSuccess: async () => {
        await client.invalidateQueries({
          queryKey: rpcQuery.agentAccess.list.key(),
        });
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
        render={
          <Button
            type="button"
            variant="destructive"
            disabled={!hydrated || disabled}
          />
        }
      >
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke connection</AlertDialogTitle>
          <AlertDialogDescription>
            Revoke <strong className="wrap-anywhere">{connection.name}</strong>?
            Future requests using this connection will be denied, including
            requests to previously obtained file addresses. Other connections
            will keep their access. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm">
            Unable to revoke the connection. Try again.
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive-solid"
            disabled={mutation.isPending}
            onClick={() => {
              mutation.mutate({ id: connection.id });
            }}
          >
            {mutation.isPending ? "Revoking…" : "Revoke connection"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
