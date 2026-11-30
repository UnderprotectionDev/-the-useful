import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const NativeSelect = ({ className, ...props }: ComponentProps<"select">) => (
  <select
    data-slot="native-select"
    className={cn(
      "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
      className
    )}
    {...props}
  />
);

const NativeSelectOption = (props: ComponentProps<"option">) => (
  <option data-slot="native-select-option" {...props} />
);

export { NativeSelect, NativeSelectOption };
