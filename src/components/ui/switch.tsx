"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

const Switch = ({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default";
}) => (
  <SwitchPrimitive.Root
    data-slot="switch"
    data-size={size}
    className={cn(
      "peer group/switch relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors duration-(--duration-fast) ease-out outline-none group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 not-data-disabled:hover:hover-halo focus-visible:focus-ring aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive data-checked:bg-primary data-checked:hover:bg-primary-hover data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-disabled data-unchecked:bg-selection data-unchecked:hover:bg-border-raised data-[size=default]:h-[18px] data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6",
      className
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      data-slot="switch-thumb"
      className="pointer-events-none block rounded-full bg-muted-foreground ring-0 transition-[translate,background-color] duration-(--duration-fast) ease-out group-data-[size=default]/switch:size-3.5 group-data-[size=sm]/switch:size-2.5 data-checked:bg-background group-data-[size=default]/switch:data-checked:translate-x-3.5 group-data-[size=sm]/switch:data-checked:translate-x-2.5 data-unchecked:group-hover/switch:bg-foreground group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0"
    />
  </SwitchPrimitive.Root>
);

export { Switch };
