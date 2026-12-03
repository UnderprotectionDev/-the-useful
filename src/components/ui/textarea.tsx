import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = ({
  className,
  ...props
}: React.ComponentProps<"textarea">) => (
  <textarea
    data-slot="textarea"
    className={cn(
      "flex field-sizing-content min-h-16 w-full rounded-sm border border-border-raised bg-background px-3 py-2 text-label transition-colors outline-none placeholder:text-muted-foreground hover:border-border-strong focus-visible:border-border-strong focus-visible:focus-ring disabled:cursor-not-allowed disabled:bg-background disabled:opacity-disabled aria-invalid:border-destructive",
      className
    )}
    {...props}
  />
);

export { Textarea };
