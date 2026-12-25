import {
  createContext,
  use,
  useId,
  useState,
  useSyncExternalStore,
} from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

// Item page frame (Paper 05): a sticky 60px header over a reading column and
// an optional 388px Inspector, each scrolling on its own inside the shell
// panel. `data-page="flush"` lets the shell panel drop its padding.
export const ItemPageLayout = ({
  header,
  children,
  inspector,
  readingLabel,
  fill = false,
}: {
  header: ReactNode;
  children: ReactNode;
  inspector?: ReactNode;
  readingLabel: string;
  // The child lays out and scrolls itself (the editor's docked toolbar).
  fill?: boolean;
}) => (
  <div
    data-page="flush"
    className="flex h-[calc(100dvh-64px)] min-h-0 flex-col"
  >
    <div className="flex h-15 shrink-0 items-center justify-between gap-4 border-b border-divider pr-4 pl-5 max-sm:gap-2 max-sm:px-3">
      {header}
    </div>
    <div className="flex min-h-0 flex-1">
      {fill ? (
        <section
          aria-label={readingLabel}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {children}
        </section>
      ) : (
        <ScrollArea
          aria-label={readingLabel}
          className="min-w-0 flex-1 [&>[data-slot=scroll-area-viewport]]:focus-visible:ring-0"
        >
          {children}
        </ScrollArea>
      )}
      {inspector}
    </div>
  </div>
);

// The reading column's padding and rhythm (56 top, 72 left, 64 right).
export const ReadingColumn = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      "flex flex-col items-start gap-10 px-6 pt-14 pb-28 lg:pr-16 lg:pl-18",
      className
    )}
  >
    {children}
  </div>
);

// The Inspector docks beside the reading column from the `lg` breakpoint
// (--breakpoint-lg) and opens as a sheet below it.
const dockedQuery = "(width >= 1200px)";
const subscribeDocked = (onChange: () => void) => {
  const query = window.matchMedia(dockedQuery);
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
};
const useInspectorDocked = () =>
  useSyncExternalStore(
    subscribeDocked,
    () => window.matchMedia(dockedQuery).matches,
    () => true
  );

// The docked Inspector starts open; the sheet stays closed until asked for.
export const useInspectorState = () => {
  const docked = useInspectorDocked();
  const [dockedOpen, setDockedOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  return {
    docked,
    dockedOpen,
    handleDockedOpenChange: setDockedOpen,
    open: docked ? dockedOpen : sheetOpen,
    handleOpenChange: docked ? setDockedOpen : setSheetOpen,
  };
};
type InspectorState = ReturnType<typeof useInspectorState>;

const InSheet = createContext(false);

// One Inspector for every width. The docked copy stays mounted while open
// (its frame hides itself below `lg`, so dialogs it opened survive a resize);
// below `lg` the same content also opens in a right-hand sheet.
export const ResponsiveInspector = ({
  state,
  label,
  children,
  initialFocus,
}: {
  state: InspectorState;
  label: string;
  children: ReactElement;
  initialFocus?: ComponentProps<typeof SheetContent>["initialFocus"];
}) => (
  <>
    {state.dockedOpen && children}
    {!state.docked && (
      <Sheet open={state.open} onOpenChange={state.handleOpenChange}>
        <SheetContent
          side="right"
          initialFocus={initialFocus}
          showCloseButton={false}
          className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:max-w-[388px] data-[side=right]:sm:max-w-[388px]"
        >
          <SheetTitle className="sr-only">{label}</SheetTitle>
          <InSheet value>{children}</InSheet>
        </SheetContent>
      </Sheet>
    )}
  </>
);

export const InspectorFrame = ({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) => (
  <aside
    aria-label={label}
    className={cn(
      use(InSheet)
        ? "flex min-h-0 flex-1 flex-col"
        : "hidden w-[388px] shrink-0 border-l border-divider lg:flex lg:flex-col",
      className
    )}
  >
    {children}
  </aside>
);

// Inspector section: 20px sides, divider below.
export const InspectorSection = ({
  label,
  children,
  className,
  aside,
}: {
  label?: ReactNode;
  children: ReactNode;
  className?: string;
  aside?: ReactNode;
}) => {
  // A labelled section is a named region, so its heading names its controls.
  const labelId = useId();
  return (
    <section
      aria-labelledby={label === undefined ? undefined : labelId}
      className={cn(
        "flex flex-col gap-2.5 border-b border-divider px-5 py-4",
        className
      )}
    >
      {(label !== undefined || aside !== undefined) && (
        <div className="flex items-center justify-between gap-3">
          {label !== undefined && (
            <h3 id={labelId} className="text-caption text-subtle-foreground">
              {label}
            </h3>
          )}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
};
