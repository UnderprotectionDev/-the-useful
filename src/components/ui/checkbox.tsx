"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const Checkbox = ({ className, ...props }: CheckboxPrimitive.Root.Props) => (
  <CheckboxPrimitive.Root
    data-slot="checkbox"
    className={cn(
      "peer relative flex size-4 shrink-0 items-center justify-center rounded-xs border border-input bg-background transition-colors outline-none group-has-disabled/field:opacity-disabled group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 not-data-disabled:hover:hover-halo focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-disabled not-data-disabled:in-[label:hover]:hover-halo aria-invalid:border-destructive aria-invalid:aria-checked:border-destructive data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary data-checked:hover:border-primary-hover data-checked:hover:bg-primary-hover data-disabled:opacity-disabled data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:hover:border-primary-hover data-indeterminate:hover:bg-primary-hover",
      className
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator
      data-slot="checkbox-indicator"
      className="group/indicator grid place-content-center text-current transition-none [&>svg]:size-3 [&>svg]:stroke-[2.5]"
    >
      <CheckIcon className="group-data-indeterminate/indicator:hidden" />
      <MinusIcon className="hidden group-data-indeterminate/indicator:block" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
);

export { Checkbox };
