import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = ({
  className,
  ...props
}: React.ComponentProps<"textarea">) => (
  <textarea
    data-slot="textarea"
    className={cn(
      "flex field-sizing-content max-h-[calc(8*var(--leading-label)+18px)] min-h-16 w-full resize-none overflow-y-auto rounded-sm border border-border-strong bg-background px-3 py-2 text-label transition-colors outline-none placeholder:text-muted-foreground read-only:border-border-raised read-only:bg-card hover:border-ring read-only:hover:border-border-raised focus-visible:border-border-strong focus-visible:focus-ring disabled:cursor-not-allowed disabled:bg-background disabled:opacity-disabled aria-invalid:border-destructive",
      className
    )}
    {...props}
  />
);

export { Textarea };
