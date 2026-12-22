import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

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
import { useRefreshOutdated } from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

// Conflict and missing-Item messages explain why the action no longer applies.
export const lifecycleErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ORPCError &&
  (error.code === "CONFLICT" || error.code === "NOT_FOUND")
    ? error.message
    : fallback;

export interface LifecycleDialogControl {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: RefObject<HTMLElement | null>;
}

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
  options: Omit<
    UseMutationOptions<TData, TError, TInput>,
    "onSuccess" | "onError"
  >;
  input: NoInfer<TInput>;
  invalidate: () => Promise<void>;
  afterClose?: () => Promise<void>;
  // Opened from elsewhere (the Item page More menu) instead of its own button.
  control?: LifecycleDialogControl;
  appearance?: "restore" | "delete";
  onComplete?: (data: TData) => void;
}

const ConfirmationHeader = ({
  appearance,
  title,
  description,
  icon,
  pending,
}: {
  appearance?: "restore" | "delete";
  title: string;
  description: ReactNode;
  icon: ReactNode;
  pending: boolean;
}) => (
  <AlertDialogHeader
    className={
      appearance === undefined
        ? undefined
        : "flex flex-row items-center gap-3.5 text-left"
    }
  >
    {appearance === "delete" && (
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-destructive text-destructive [&_svg]:size-4">
        {icon}
      </span>
    )}
    <AlertDialogTitle>{title}</AlertDialogTitle>
    {appearance === "restore" && (
      <AlertDialogCancel
        aria-label="Close"
        variant="ghost"
        size="icon-sm"
        className="ml-auto text-muted-foreground"
        disabled={pending}
      >
        <X aria-hidden="true" />
      </AlertDialogCancel>
    )}
    <AlertDialogDescription
      className={appearance === undefined ? undefined : "sr-only"}
    >
      {description}
    </AlertDialogDescription>
  </AlertDialogHeader>
);

const confirmationWidths = {
  restore: "data-[size=default]:sm:max-w-[460px]",
  delete: "data-[size=default]:sm:max-w-[420px]",
};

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
  control,
  appearance,
  onComplete,
}: ConfirmationProps<TData, TError, TInput>) => {
  const hydrated = useHydrated();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = control?.open ?? ownOpen;
  const setOpen = control?.onOpenChange ?? setOwnOpen;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const refreshOutdated = useRefreshOutdated();
  const mutation = useMutation({
    ...options,
    // Not awaited: the dialog explains the failure while the page catches up.
    onError: (error) => {
      void refreshOutdated(error);
    },
    onSuccess: async (data) => {
      await invalidate();
      setOpen(false);
      await afterClose?.();
      onComplete?.(data);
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
        if (next || mutation.isError) {
          mutation.reset();
        }
        setOpen(next);
      }}
    >
      {control === undefined && (
        <AlertDialogTrigger
          className={buttonVariants(
            appearance === "restore"
              ? { variant: "default", size: "sm" }
              : { variant: "outline", size: "default" }
          )}
          disabled={!hydrated || refreshing}
        >
          {icon}
          {action}
        </AlertDialogTrigger>
      )}
      <AlertDialogContent
        forceBackdrop
        initialFocus={cancelRef}
        finalFocus={control?.trigger}
        className={
          appearance === undefined
            ? undefined
            : cn(
                "max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto shadow-popover ring-1 ring-border-raised ring-inset [@media(min-height:850px)]:top-[26.5dvh] [@media(min-height:850px)]:max-h-[70dvh] [@media(min-height:850px)]:translate-y-0",
                confirmationWidths[appearance]
              )
        }
      >
        <ConfirmationHeader
          appearance={appearance}
          title={title}
          description={description}
          icon={icon}
          pending={mutation.isPending}
        />
        {children}
        {mutation.isError && (
          <p role="alert" className="text-sm text-foreground">
            {lifecycleErrorMessage(mutation.error, failureMessage)}
          </p>
        )}
        <AlertDialogFooter
          className={
            appearance === undefined ? undefined : "flex-row justify-end"
          }
        >
          <AlertDialogCancel ref={cancelRef} disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive-solid" : "default"}
            disabled={mutation.isPending || refreshing}
            onClick={() => {
              mutation.mutate(input);
            }}
          >
            {appearance !== undefined && icon}
            {mutation.isPending ? pendingLabel : action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
