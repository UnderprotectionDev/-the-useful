"use client";

import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlIndicator,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from "@ui-sdk/react/segmented-control";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

// ui-sdk owns the radio-group keyboard, focus and ARIA behaviour; this wrapper
// only draws the Paper segmented switch (sidebar well, selection pill).
const SegmentedControl = ({
  className,
  indicatorClassName,
  children,
  ...props
}: Omit<ComponentProps<typeof SegmentedControlPrimitive>, "children"> & {
  children: ReactNode;
  indicatorClassName?: string;
}) => (
  <SegmentedControlPrimitive
    className={cn(
      "relative isolate inline-flex shrink-0 items-center gap-0.5 rounded-md border border-divider bg-sidebar p-[3px]",
      className
    )}
    {...props}
  >
    <SegmentedControlIndicator
      className={cn(
        "absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-sm border border-border bg-selection transition-[left,width] duration-200 ease-out not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none",
        indicatorClassName
      )}
    />
    {children}
  </SegmentedControlPrimitive>
);

const SegmentedControlItem = ({
  className,
  ...props
}: ComponentProps<typeof SegmentedControlItemPrimitive>) => (
  <SegmentedControlItemPrimitive
    className={cn(
      "inline-flex h-7 items-center justify-center gap-[7px] rounded-sm px-3 text-label font-medium whitespace-nowrap text-muted-foreground outline-none select-none hover:text-foreground focus-visible:focus-ring data-checked:font-semibold data-checked:text-foreground data-disabled:pointer-events-none data-disabled:opacity-disabled [&_svg]:size-3.5 [&_svg]:shrink-0",
      className
    )}
    {...props}
  />
);

export { SegmentedControl, SegmentedControlItem };
