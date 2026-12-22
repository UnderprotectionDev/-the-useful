import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

// Failed read with a Retry action; children add context-specific actions.
export const RetryAlert = ({
  message,
  pending = false,
  onRetry,
  children,
}: {
  message: string;
  pending?: boolean;
  onRetry: () => void;
  children?: ReactNode;
}) => (
  <div className="space-y-2">
    <p role="alert">{message}</p>
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={pending}
        // A second failure leaves the keyboard on Retry.
        focusableWhenDisabled
        className="data-disabled:pointer-events-none data-disabled:opacity-disabled"
        onClick={onRetry}
      >
        Retry
      </Button>
      {children}
    </div>
  </div>
);
