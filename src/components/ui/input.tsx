import { Input as InputPrimitive } from "@base-ui/react/input";
import * as React from "react";

import { cn } from "@/lib/utils";

const Input = ({
  className,
  type,
  ...props
}: React.ComponentProps<"input">) => (
  <InputPrimitive
    type={type}
    data-slot="input"
    className={cn(
      "h-8 w-full min-w-0 rounded-sm border border-border-strong bg-background px-3 py-1 text-label transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground read-only:border-border-raised read-only:bg-card hover:border-ring read-only:hover:border-border-raised focus-visible:border-border-strong focus-visible:focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-background disabled:opacity-disabled aria-invalid:border-destructive",
      className
    )}
    {...props}
  />
);

export { Input };
