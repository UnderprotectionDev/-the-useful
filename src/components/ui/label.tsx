import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const Label = ({ className, htmlFor, ...props }: ComponentProps<"label">) => (
  <label
    htmlFor={htmlFor}
    data-slot="label"
    className={cn(
      "flex items-center gap-2 text-sm leading-none font-medium select-none",
      className
    )}
    {...props}
  />
);

export { Label };
