"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

const Label = ({
  className,
  htmlFor,
  ...props
}: React.ComponentProps<"label">) => (
  <label
    htmlFor={htmlFor}
    data-slot="label"
    className={cn(
      "flex items-center gap-2 text-label font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-disabled peer-disabled:cursor-not-allowed peer-disabled:opacity-disabled",
      className
    )}
    {...props}
  />
);

export { Label };
