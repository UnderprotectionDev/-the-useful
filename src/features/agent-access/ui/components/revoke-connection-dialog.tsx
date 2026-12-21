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

import { AgentMark } from "./agent-mark";

const listing = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

// Names the connections that stay connected, so revoking one is unambiguous.
const keepsAccess = (others: AgentConnection[]) => {
  if (others.length === 0) {
    return "";
  }
  const names = listing(others.map(({ name }) => name));
  return others.length === 1
    ? ` ${names} keeps its access.`
    : ` ${names} keep their access.`;
};

export const RevokeConnectionDialog = ({
  connection,
  others,
  label = "Revoke connection",
  size = "lg",
  disabled = false,
}: {
  connection: AgentConnection;
  others: AgentConnection[];
  label?: string;
  size?: "sm" | "lg";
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
            size={size}
            disabled={!hydrated || disabled}
          />
        }
      >
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent
        initialFocus={cancelRef}
        className="data-[size=default]:sm:max-w-[420px]"
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AgentMark name={connection.name} />
            <span className="min-w-0 wrap-anywhere">
              Revoke {connection.name}?
            </span>
          </AlertDialogTitle>
          <AlertDialogDescription className="text-body-sm">
            Starting with its next request, {connection.name} loses access,
            including through file URLs it already has.
            {keepsAccess(others)} This cannot be undone.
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
