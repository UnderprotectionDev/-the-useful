import { CircleAlert, RotateCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

// Paper 17.1: what a content area shows instead of its content. One icon, one
// sentence each for what happened and what to do, and the action that does it.
export const ContentState = ({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description: ReactNode;
  children?: ReactNode;
  className?: string;
}) => (
  <Empty
    className={cn(
      "flex-none justify-start rounded-none p-0 pt-16 pb-8",
      className
    )}
  >
    {Icon && (
      <EmptyMedia className="mb-0 text-muted-foreground">
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-5" />
      </EmptyMedia>
    )}
    <EmptyHeader>
      <EmptyTitle>
        <h2>{title}</h2>
      </EmptyTitle>
      <EmptyDescription className="text-body-sm">
        {description}
      </EmptyDescription>
    </EmptyHeader>
    {children !== undefined && <EmptyContent>{children}</EmptyContent>}
  </Empty>
);

// A read that failed is not an empty result: it says so and offers Retry.
export const ContentError = ({
  title,
  description,
  pending = false,
  onRetry,
}: {
  title: string;
  description: string;
  pending?: boolean;
  onRetry: () => void;
}) => (
  <div role="alert">
    <ContentState
      icon={CircleAlert}
      title={title}
      description={description}
      className="[&_[data-slot=empty-icon]]:text-destructive"
    >
      <Button
        variant="outline"
        disabled={pending}
        focusableWhenDisabled
        onClick={onRetry}
      >
        <RotateCw
          aria-hidden="true"
          className={cn(pending && "animate-spin")}
        />
        Retry
      </Button>
    </ContentState>
  </div>
);
