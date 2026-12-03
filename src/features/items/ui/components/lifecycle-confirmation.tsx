import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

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

// Conflict and missing-Item messages explain why the action no longer applies.
export const lifecycleErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ORPCError &&
  (error.code === "CONFLICT" || error.code === "NOT_FOUND")
    ? error.message
    : fallback;

interface ConfirmationProps<TData, TError, TInput> {
  action: string;
  title: string;
  description: ReactNode;
  icon: ReactNode;
  pendingLabel: string;
  failureMessage: string;
  refreshing: boolean;
  destructive?: boolean;
  children?: ReactNode;
  options: Omit<UseMutationOptions<TData, TError, TInput>, "onSuccess">;
  input: NoInfer<TInput>;
  invalidate: () => Promise<void>;
  afterClose?: () => Promise<void>;
}

export const LifecycleConfirmation = <TData, TError, TInput>({
  action,
  title,
  description,
  icon,
  pendingLabel,
  failureMessage,
  refreshing,
  destructive = false,
  children,
  options,
  input,
  invalidate,
  afterClose,
}: ConfirmationProps<TData, TError, TInput>) => {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const mutation = useMutation({
    ...options,
    onSuccess: async () => {
      await invalidate();
      setOpen(false);
      await afterClose?.();
    },
  });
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
          variant: destructive ? "destructive" : "outline",
        })}
        disabled={!hydrated || refreshing}
      >
        {icon}
        {action}
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {lifecycleErrorMessage(mutation.error, failureMessage)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={mutation.isPending || refreshing}
            onClick={() => {
              mutation.mutate(input);
            }}
          >
            {mutation.isPending ? pendingLabel : action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
