import type { InfiniteData, QueryKey } from "@tanstack/react-query";
import { ListboxItem } from "@ui-sdk/react/listbox";
import { ArrowDownUp, Check, ChevronDown, ChevronLeft } from "lucide-react";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { originName } from "@/features/items/schemas";
import type {
  InboxItem,
  ItemOrder,
  Origin,
  WorkbenchCounts,
} from "@/features/items/schemas";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { cn } from "@/lib/utils";

import { ItemThumbnail, itemAge } from "./item-thumbnail";

// The list-and-preview workbench shared by the Inbox (Paper 03.4) and
// Unreviewed agent items (Paper 15.1): Origin filter, order, rows and the
// preview pane's property rows.

export const savedBy = (origin: Origin) =>
  origin === "user" ? "Saved by you" : `Saved by ${originName(origin)}`;

interface WorkbenchView {
  origin?: string;
  order: ItemOrder;
  // When the rows it replaced were read; see useWorkbenchRows.
  since: number;
}

// Who saved the listed Items and their order. `listed` follows `view` once its
// rows have loaded, so the current rows stay on screen until then.
export const useWorkbenchView = () => {
  const [view, setView] = useState<WorkbenchView>({
    order: "oldest",
    since: 0,
  });
  return { view, setView, listed: useDeferredValue(view) };
};

const emptyCounts: WorkbenchCounts = { total: 0, origins: [] };

export interface WorkbenchRows<Row> {
  counts: WorkbenchCounts;
  total: number;
  outdated: boolean;
  items: Row[];
  hasNextPage: boolean;
}

export const useWorkbenchRows = <Row,>(
  { view, setView, listed }: ReturnType<typeof useWorkbenchView>,
  queryKey: QueryKey,
  query: {
    data: InfiniteData<{ counts: WorkbenchCounts; items: Row[] }>;
    dataUpdatedAt: number;
    isFetching: boolean;
    hasNextPage: boolean;
  }
): WorkbenchRows<Row> => {
  const counts = query.data.pages[0]?.counts ?? emptyCounts;
  const countOf = (name: string | undefined) =>
    name === undefined
      ? counts.total
      : (counts.origins.find((entry) => entry.name === name)?.count ?? 0);
  // Rows cached for this filter before a write can still show Items that left
  // the list since; they stay hidden until read again.
  const outdated =
    useIsInvalidated(queryKey) &&
    query.isFetching &&
    query.dataUpdatedAt < listed.since;
  // The last Item of the chosen Origin left the list and took its filter along.
  if (!outdated && view.origin !== undefined && countOf(view.origin) === 0) {
    setView({ ...view, origin: undefined, since: query.dataUpdatedAt });
  }
  return {
    counts,
    total: countOf(listed.origin),
    outdated,
    items: outdated ? [] : query.data.pages.flatMap((page) => page.items),
    hasNextPage: query.hasNextPage && !outdated,
  };
};

// The Item an address or the end of the loaded rows points to did not load.
export const LinkedItemError = ({
  query: { isFetching, refetch },
}: {
  query: { isFetching: boolean; refetch: () => Promise<unknown> };
}) => (
  <div className="py-3 font-sans text-body-sm">
    <RetryAlert
      message="Unable to load the selected Item. Try again."
      pending={isFetching}
      onRetry={() => {
        void refetch();
      }}
    />
  </div>
);

// The Listbox moves focus without scrolling the page, so its last loaded row
// asks for more Items itself.
export const useListEnd = (items: { id: string }[]) => {
  const [highlighted, setHighlighted] = useState<string | null>(null);
  return {
    reached: highlighted !== null && highlighted === items.at(-1)?.id,
    handleHighlight: (value: string | null) => {
      setHighlighted(value);
    },
  };
};

// The row now at the selected Item's place: its neighbour, once a write takes
// the Item off the list. Another filter or order starts from the top.
export const useSuccessor = <Row extends { id: string }>(
  items: Row[],
  selectedId: string | undefined,
  listed: WorkbenchView
) => {
  const index = items.findIndex(({ id }) => id === selectedId);
  const [place, setPlace] = useState({ listed, index: 0 });
  const next =
    index === -1 && place.listed === listed ? place.index : Math.max(index, 0);
  if (place.listed !== listed || place.index !== next) {
    setPlace({ listed, index: next });
  }
  return items.at(Math.min(next, items.length - 1)) ?? null;
};

// Below `lg` the list and the preview take turns instead of standing side by
// side. Moving through the list only selects; a press or Enter opens the Item.
export const useNarrowPreview = (
  linkedId: string | undefined,
  shownId: string | undefined
) => {
  const [opened, setOpened] = useState(linkedId !== undefined);
  const returning = useRef(false);
  const open = opened && shownId !== undefined && shownId === linkedId;
  useEffect(() => {
    if (!open && returning.current) {
      returning.current = false;
      document
        .querySelector<HTMLElement>("[data-workbench-row][aria-selected=true]")
        ?.focus();
    }
  }, [open]);
  return {
    open,
    setOpened,
    handleBack: () => {
      returning.current = true;
      setOpened(false);
    },
  };
};

// The previewed Item, with a way back to the list where the list is hidden.
export const WorkbenchPane = ({
  title,
  backLabel,
  narrow: { open, handleBack },
  children,
}: {
  title: string;
  backLabel: string;
  narrow: ReturnType<typeof useNarrowPreview>;
  children: ReactNode;
}) => {
  const back = useRef<HTMLButtonElement>(null);
  // Hidden from `lg` up, where focusing it does nothing.
  useEffect(() => {
    if (open) {
      back.current?.focus();
    }
  }, [open]);
  return (
    <article
      aria-label={title}
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-5 pt-5 lg:pl-8",
        !open && "max-lg:hidden"
      )}
    >
      <Button
        ref={back}
        variant="ghost"
        className="-ml-2.5 self-start text-muted-foreground lg:hidden"
        onClick={handleBack}
      >
        <ChevronLeft aria-hidden="true" />
        {backLabel}
      </Button>
      {children}
    </article>
  );
};

// Once an Item leaves the list, keep the focus on the row that replaced it.
export const focusSelectedRow = () => {
  keepPageFocus(() =>
    document.querySelector("[data-workbench-row][aria-selected=true]")
  );
};

export const OriginFilter = ({
  counts,
  value,
  onValueChange,
}: {
  counts: WorkbenchCounts;
  value: string | undefined;
  onValueChange: (value: string | undefined) => void;
}) => {
  const tab = (entry: string | undefined, label: string, count: number) => (
    <button
      key={label}
      type="button"
      aria-pressed={value === entry}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-sm px-2.5 font-sans text-body-sm text-muted-foreground outline-none hover:bg-highlight focus-visible:focus-ring",
        value === entry &&
          "bg-selection font-medium text-foreground hover:bg-selection"
      )}
      onClick={() => {
        onValueChange(entry);
      }}
    >
      {label}
      <span
        className={cn(
          "font-mono text-[12px] leading-4 text-subtle-foreground",
          value === entry && "text-muted-foreground"
        )}
      >
        {count}
      </span>
    </button>
  );
  return (
    <fieldset className="flex flex-wrap items-center gap-0.5">
      <legend className="sr-only">Saved by</legend>
      {tab(undefined, "All", counts.total)}
      {counts.origins.map(({ name, count }) => tab(name, name, count))}
    </fieldset>
  );
};

export const OrderMenu = ({
  value,
  onValueChange,
}: {
  value: ItemOrder;
  onValueChange: (value: ItemOrder) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          className="-ml-2.5 h-7 gap-1.5 px-2.5 font-sans font-normal text-muted-foreground"
        />
      }
    >
      <ArrowDownUp aria-hidden="true" className="size-3.5" />
      {value === "oldest" ? "Oldest first" : "Newest first"}
      <ChevronDown
        aria-hidden="true"
        className="size-3 text-subtle-foreground"
      />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-44">
      <DropdownMenuRadioGroup
        value={value}
        onValueChange={(next: ItemOrder) => {
          onValueChange(next);
        }}
      >
        <DropdownMenuRadioItem closeOnClick value="oldest">
          Oldest first
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem closeOnClick value="newest">
          Newest first
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);

// One Item in the workbench list: thumbnail, title, age, description and a
// meta line. `meta` is the caption line under the description.
export const WorkbenchRow = ({
  entry,
  now,
  meta,
  checkbox = false,
  descriptionLines = 2,
  onOpen,
}: {
  entry: Pick<
    InboxItem,
    "id" | "title" | "description" | "createdAt" | "itemType" | "preview"
  > &
    Parameters<typeof ItemThumbnail>[0]["entry"];
  now: number;
  meta: ReactNode;
  checkbox?: boolean;
  descriptionLines?: 1 | 2;
  // A press or Enter, also on the row that is already selected.
  onOpen?: () => void;
}) => (
  <ListboxItem
    value={entry.id}
    label={entry.title}
    data-workbench-row={entry.id}
    onClick={onOpen}
    onKeyDown={(event) => {
      if (event.key === "Enter") {
        onOpen?.();
      }
    }}
    className="group/row flex min-h-21 cursor-default items-center gap-3.5 rounded-md p-2 outline-none hover:bg-highlight data-highlighted:focus-visible:focus-ring data-selected:bg-selection data-selected:inset-ring-1 data-selected:inset-ring-selected-ring"
  >
    {checkbox && (
      <span
        aria-hidden="true"
        className="grid size-4 shrink-0 place-items-center rounded-xs border border-input group-data-selected/row:border-foreground group-data-selected/row:bg-foreground group-data-selected/row:text-background"
      >
        <Check className="hidden size-3 stroke-[2.5] group-data-selected/row:block" />
      </span>
    )}
    <ItemThumbnail
      entry={entry}
      preview={entry.preview}
      className="h-16 w-20"
    />
    <span className="flex min-w-0 flex-1 flex-col gap-0.75 font-sans">
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="line-clamp-2 min-w-0 flex-1 text-body-sm font-medium wrap-anywhere">
          {entry.title}
        </span>
        <time
          dateTime={entry.createdAt}
          className="w-7 shrink-0 text-right font-mono text-caption text-subtle-foreground group-data-selected/row:text-muted-foreground max-lg:hidden"
        >
          {itemAge(entry.createdAt, now)}
        </time>
      </span>
      {entry.description !== null && entry.description !== "" && (
        <span
          className={cn(
            "text-[12px] leading-4 text-muted-foreground",
            descriptionLines === 1 ? "truncate" : "line-clamp-2"
          )}
        >
          {entry.description}
        </span>
      )}
      <span className="flex min-w-0 text-caption whitespace-pre text-subtle-foreground group-data-selected/row:text-muted-foreground">
        {meta}
        {/* On a phone the title takes the full width. */}
        <time dateTime={entry.createdAt} className="shrink-0 lg:hidden">
          {" · "}
          {itemAge(entry.createdAt, now)}
        </time>
      </span>
    </span>
  </ListboxItem>
);

export const PropertyRow = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex min-h-8 items-center gap-3">
    <span className="w-22 shrink-0 text-body-sm text-subtle-foreground">
      {label}
    </span>
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-body-sm">
      {children}
    </div>
  </div>
);
