"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import {
  XIcon,
  ArchiveIcon,
  CopyIcon,
  Trash2Icon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const toast = ToastPrimitive.createToastManager();

const ACTION_TIMEOUT = 8000;

// Lifetimes by kind, whichever API created or updated the toast: errors stay
// until dismissed, toasts with an action (Undo, Open Item) stay 8s, and plain
// confirmations use the Toaster's 4s default. The lifetime is derived again
// whenever a toast changes kind; an explicit timeout from the caller is kept.
const lifetimeFor = (item: ToastPrimitive.Root.ToastObject) => {
  if (item.type === "error") {
    return 0;
  }
  return item.actionProps ? ACTION_TIMEOUT : undefined;
};

const ToastLifetimes = () => {
  const { toasts, update } = ToastPrimitive.useToastManager();
  const assigned = React.useRef(new Map<string, number | undefined>());
  React.useEffect(() => {
    const owned = assigned.current;
    for (const id of owned.keys()) {
      if (!toasts.some((item) => item.id === id)) {
        owned.delete(id);
      }
    }
    for (const item of toasts) {
      if (item.transitionStatus === "ending") {
        continue;
      }
      const lifetime = lifetimeFor(item);
      const ours =
        item.type === "error" ||
        item.timeout === undefined ||
        (owned.has(item.id) && owned.get(item.id) === item.timeout);
      if (ours && item.timeout !== lifetime) {
        owned.set(item.id, lifetime);
        update(item.id, { timeout: lifetime });
      }
    }
  }, [toasts, update]);
  return null;
};

const ToastProvider = ({ ...props }: ToastPrimitive.Provider.Props) => (
  <ToastPrimitive.Provider {...props} />
);

const ToastPortal = ({ ...props }: ToastPrimitive.Portal.Props) => (
  <ToastPrimitive.Portal data-slot="toast-portal" {...props} />
);

// Toasts sit above popovers (50) and sheets or drawers (60) but below dialog
// scrims and popups (70), so a toast never covers a dialog's footer.
const ToastViewport = ({
  className,
  ...props
}: ToastPrimitive.Viewport.Props) => (
  <ToastPrimitive.Viewport
    data-slot="toast-viewport"
    className={cn(
      "pointer-events-none fixed inset-x-4 bottom-4 z-65 mx-auto w-auto max-w-[360px] outline-none sm:right-4 sm:left-auto sm:mx-0 sm:w-full sm:has-[[data-type=archive]:only-child]:bottom-[max(16px,calc(100dvh-884px))]",
      className
    )}
    {...props}
  />
);

const Toast = ({ className, ...props }: ToastPrimitive.Root.Props) => (
  <ToastPrimitive.Root
    data-slot="toast"
    className={cn(
      "group/toast pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-md bg-popover text-popover-foreground shadow-menu will-change-transform outline-none select-none focus-visible:focus-ring",
      "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
      "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_180ms_var(--ease-out),opacity_120ms,height_180ms]",
      "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
      "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
      "data-limited:invisible data-starting-style:[transform:translateY(150%)]",
      "[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(150%)]",
      "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
      "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
      "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
      "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
      "data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
      "data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
      "data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
      "data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
      className
    )}
    {...props}
  />
);

const ToastContent = ({
  className,
  ...props
}: ToastPrimitive.Content.Props) => (
  <ToastPrimitive.Content
    data-slot="toast-content"
    className={cn(
      "flex h-full items-center gap-2.5 overflow-hidden px-4 py-2.5 data-behind:invisible data-expanded:visible",
      className
    )}
    {...props}
  />
);

const ToastTitle = ({ className, ...props }: ToastPrimitive.Title.Props) => (
  <ToastPrimitive.Title
    data-slot="toast-title"
    className={cn("text-label font-normal wrap-anywhere", className)}
    {...props}
  />
);

const ToastDescription = ({
  className,
  ...props
}: ToastPrimitive.Description.Props) => (
  <ToastPrimitive.Description
    data-slot="toast-description"
    className={cn(
      "text-body-sm wrap-anywhere text-muted-foreground",
      className
    )}
    {...props}
  />
);

const toastActionRender = <Button variant="outline" size="sm" />;
const toastCloseRender = <Button variant="ghost" size="icon-sm" />;

const ToastAction = ({
  className,
  render = toastActionRender,
  ...props
}: ToastPrimitive.Action.Props) => (
  <ToastPrimitive.Action
    data-slot="toast-action"
    render={render}
    className={cn("shrink-0", className)}
    {...props}
  />
);

const ToastClose = ({
  className,
  children,
  render = toastCloseRender,
  ...props
}: ToastPrimitive.Close.Props) => (
  <ToastPrimitive.Close
    data-slot="toast-close"
    aria-label="Close toast"
    render={render}
    className={cn(
      "relative shrink-0 text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground",
      className
    )}
    {...props}
  >
    {children ?? <XIcon aria-hidden="true" />}
  </ToastPrimitive.Close>
);

const ToastIcon = ({ type }: { type: string | undefined }) => {
  let icon: React.ReactNode = null;

  if (type === "success") {
    icon = (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" className="fill-success" />
        <path
          d="m7.5 12 3 3 6-6"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-success-foreground"
        />
      </svg>
    );
  }

  if (type === "info") {
    icon = <InfoIcon className="text-info" aria-hidden="true" />;
  }

  if (type === "warning") {
    icon = <TriangleAlertIcon className="text-warning" aria-hidden="true" />;
  }

  if (type === "error") {
    icon = <OctagonXIcon className="text-destructive" aria-hidden="true" />;
  }

  if (type === "copy") {
    icon = <CopyIcon className="text-subtle-foreground" aria-hidden="true" />;
  }

  if (type === "archive") {
    icon = (
      <ArchiveIcon className="text-subtle-foreground" aria-hidden="true" />
    );
  }

  if (type === "trash") {
    icon = <Trash2Icon className="text-subtle-foreground" aria-hidden="true" />;
  }

  if (type === "loading") {
    icon = <Loader2Icon className="animate-spin" aria-hidden="true" />;
  }

  if (!icon) {
    return null;
  }

  return (
    <span
      data-slot="toast-icon"
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
    >
      {icon}
    </span>
  );
};

// A confirmation with nothing to act on leaves by itself, so it has no close
// button; hovering it still pauses the timer and a swipe still dismisses it.
const isPlainSuccess = (item: ToastPrimitive.Root.ToastObject) =>
  item.type === "success" && !item.actionProps;

const ToastList = () => {
  const { toasts } = ToastPrimitive.useToastManager();

  return toasts.map((toastItem) => (
    <Toast
      key={toastItem.id}
      toast={toastItem}
      className={cn(
        "ring-1 ring-input ring-inset",
        (toastItem.type === "trash" || toastItem.type === "archive") &&
          "ring-border-raised"
      )}
    >
      <ToastContent
        className={cn(
          Boolean(toastItem.description) &&
            !["copy", "archive", "trash"].includes(toastItem.type ?? "") &&
            "items-start",
          isPlainSuccess(toastItem) && "py-3.5"
        )}
      >
        <ToastIcon type={toastItem.type} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <ToastTitle
            className={
              toastItem.type === "success" ||
              (Boolean(toastItem.description) && toastItem.type !== "copy")
                ? "font-semibold"
                : undefined
            }
          />
          {toastItem.type !== "copy" && (
            <ToastDescription className="whitespace-pre-line" />
          )}
        </div>
        {toastItem.type === "copy" && (
          <ToastDescription className="shrink-0 font-mono text-mono-sm text-subtle-foreground" />
        )}
        <ToastAction />
        {!isPlainSuccess(toastItem) && <ToastClose />}
      </ToastContent>
    </Toast>
  ));
};

const Toaster = ({
  children,
  toastManager = toast,
  timeout = 4000,
  ...props
}: ToastPrimitive.Provider.Props) => (
  <ToastProvider toastManager={toastManager} timeout={timeout} {...props}>
    {children}
    <ToastLifetimes />
    <ToastPortal>
      <ToastViewport>
        <ToastList />
      </ToastViewport>
    </ToastPortal>
  </ToastProvider>
);

const { createToastManager } = ToastPrimitive;
const { useToastManager } = ToastPrimitive;

export {
  Toaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  createToastManager,
  toast,
  useToastManager,
};
