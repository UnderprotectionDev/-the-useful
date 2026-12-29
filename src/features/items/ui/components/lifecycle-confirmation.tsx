import { useMutation } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Undo2 } from "lucide-react";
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
import { isOutdated } from "@/lib/orpc/errors";
import { useRefreshOutdated } from "@/lib/orpc/use-invalidate-library";
import { cn } from "@/lib/utils";

// Conflict and missing-Item messages explain why the action no longer applies.
export const lifecycleErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && isOutdated(error) ? error.message : fallback;

// Paper 17.3: the 420px confirmation.
export const confirmationFrame =
  "max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto data-[size=default]:sm:max-w-[420px]";

// A dialog that is still working stays open.
export const keptOpen = (pending: boolean, details: { cancel: () => void }) => {
  if (pending) {
    details.cancel();
  }
  return pending;
};

export const ConfirmationAlert = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="text-sm text-foreground">
    {children}
  </p>
);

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
  // Another dialog has the lead, so this one's button steps back.
  dimmed?: boolean;
  onComplete?: (data: TData) => void;
}

export const ConfirmationHeader = ({
  appearance,
  title,
  description,
  icon,
}: {
  // "neutral" and "restore" share the Paper 17.3 header.
  appearance?: "neutral" | "restore" | "delete";
  title: string;
  // Omitted when the dialog shows its own description.
  description?: ReactNode;
  icon: ReactNode;
}) => (
  <AlertDialogHeader
    className={
      appearance === undefined
        ? undefined
        : "flex flex-row items-center gap-3.5 text-left"
    }
  >
    {appearance !== undefined && (
      <span
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-md border [&_svg]:size-4 [&_svg]:stroke-[1.75]",
          appearance === "delete"
            ? "border-destructive text-destructive [&_svg]:stroke-[1.9]"
            : "border-border-raised text-foreground"
        )}
      >
        {icon}
      </span>
    )}
    <AlertDialogTitle
      className={appearance === undefined ? undefined : "self-center"}
    >
      {title}
    </AlertDialogTitle>
    {description !== undefined && (
      <AlertDialogDescription
        className={appearance === undefined ? undefined : "sr-only"}
      >
        {description}
      </AlertDialogDescription>
    )}
  </AlertDialogHeader>
);

// Restore leads with the primary colour until its dialog takes over.
const ConfirmationTrigger = ({
  restoring,
  open,
  disabled,
  icon,
  action,
}: {
  restoring: boolean;
  open: boolean;
  disabled: boolean;
  icon: ReactNode;
  action: string;
}) => (
  <AlertDialogTrigger
    className={cn(
      buttonVariants({ variant: restoring && !open ? "default" : "outline" }),
      restoring &&
        "gap-1.5 font-semibold [&_svg]:size-3.5! [&_svg]:stroke-[1.9]",
      restoring &&
        open &&
        "aria-expanded:bg-transparent [&_svg]:text-muted-foreground"
    )}
    disabled={disabled}
  >
    {restoring ? <Undo2 aria-hidden="true" /> : icon}
    {action}
  </AlertDialogTrigger>
);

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
  dimmed = false,
  onComplete,
}: ConfirmationProps<TData, TError, TInput>) => {
  const hydrated = useHydrated();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = control?.open ?? ownOpen;
  const setOpen = control?.onOpenChange ?? setOwnOpen;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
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
        if (keptOpen(mutation.isPending, details)) {
          return;
        }
        if (next || mutation.isError) {
          mutation.reset();
        }
        setOpen(next);
      }}
    >
      {control === undefined && (
        <ConfirmationTrigger
          restoring={appearance === "restore"}
          open={open || dimmed}
          disabled={!hydrated || refreshing}
          icon={icon}
          action={action}
        />
      )}
      <AlertDialogContent
        forceBackdrop
        // Restore undoes a move, so it leads; anything else starts on Cancel.
        initialFocus={appearance === "restore" ? actionRef : cancelRef}
        finalFocus={control?.trigger}
        className={appearance === undefined ? undefined : confirmationFrame}
      >
        <ConfirmationHeader
          appearance={appearance}
          title={title}
          description={description}
          icon={icon}
        />
        {children}
        {mutation.isError && (
          <ConfirmationAlert>
            {lifecycleErrorMessage(mutation.error, failureMessage)}
          </ConfirmationAlert>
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
            ref={actionRef}
            variant={destructive ? "destructive-solid" : "default"}
            className={appearance === "delete" ? "[&_svg]:stroke-2" : undefined}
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
