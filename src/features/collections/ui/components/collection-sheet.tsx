import type { ComponentProps, ReactNode } from "react";

import {
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export const collectionSheetClass =
  "flex gap-0 rounded-none border-l border-border-raised bg-card font-mono text-foreground shadow-[-16px_0_40px_#0006]";

export const CollectionSheet = ({
  title,
  path,
  children,
  className,
  ...props
}: ComponentProps<typeof SheetContent> & { title: string; path: string }) => (
  <SheetContent
    forceBackdrop
    className={cn(
      collectionSheetClass,
      "data-[side=right]:w-full data-[side=right]:rounded-none data-[side=right]:sm:max-w-[480px] [&>[data-slot=sheet-close]]:top-6 [&>[data-slot=sheet-close]]:right-6",
      className
    )}
    {...props}
  >
    <SheetHeader className="shrink-0 p-6 pr-16">
      <SheetTitle className="wrap-anywhere">{title}</SheetTitle>
      <SheetDescription className="wrap-anywhere">{path}</SheetDescription>
    </SheetHeader>
    {children}
  </SheetContent>
);

export const CollectionSheetBody = ({
  className,
  ...props
}: ComponentProps<"div">) => (
  <div
    className={cn(
      "min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pt-0.5 pb-6",
      className
    )}
    {...props}
  />
);

export const CollectionSheetFooter = ({
  summary,
  children,
}: {
  summary?: ReactNode;
  children: ReactNode;
}) => (
  <SheetFooter className="shrink-0 gap-3 border-t border-divider px-6 pt-3.5 pb-6">
    {summary}
    <div className="flex flex-wrap justify-end gap-2">{children}</div>
  </SheetFooter>
);
