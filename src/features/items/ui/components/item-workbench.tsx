import { ListboxItem } from "@ui-sdk/react/listbox";
import { ArrowDownUp, Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { InboxItem, Origin } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

import { ItemThumbnail, itemAge } from "./item-thumbnail";

// The list-and-preview workbench shared by the Inbox (Paper 03.4) and
// Unreviewed agent items (Paper 15.1): Origin filter, order, rows and the
// preview pane's property rows.

// "You" for Items you saved, else the connection or service that saved them.
export const originName = (origin: Origin) =>
  origin === "user" ? "You" : origin.slice(origin.indexOf(":") + 1);

export const savedBy = (origin: Origin) =>
  origin === "user" ? "Saved by you" : `Saved by ${originName(origin)}`;

export type WorkbenchOrder = "oldest" | "newest";

// Filters the rows by who saved them and orders them by when they were saved.
export const useWorkbenchRows = <
  T extends Pick<InboxItem, "origin" | "createdAt">,
>(
  items: T[]
) => {
  const [origin, setOrigin] = useState<string | null>(null);
  const [order, setOrder] = useState<WorkbenchOrder>("oldest");
  const origins = [
    ...new Set(items.map((entry) => originName(entry.origin))),
    // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
  ].sort((a, b) => {
    if (a === "You" || b === "You") {
      return a === "You" ? -1 : 1;
    }
    return a.localeCompare(b);
  });
  const shown = items
    .filter((entry) => origin === null || originName(entry.origin) === origin)
    // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
    .sort((a, b) =>
      order === "oldest"
        ? a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt)
    );
  const counts = new Map(
    origins.map((name) => [
      name,
      items.filter((entry) => originName(entry.origin) === name).length,
    ])
  );
  return {
    origin,
    handleOriginChange: setOrigin,
    order,
    handleOrderChange: setOrder,
    origins,
    counts,
    shown,
  };
};

export const OriginFilter = ({
  total,
  origins,
  counts,
  value,
  onValueChange,
}: {
  total: number;
  origins: string[];
  counts: ReadonlyMap<string, number>;
  value: string | null;
  onValueChange: (value: string | null) => void;
}) => {
  const tab = (entry: string | null, label: string, count: number) => (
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
      {tab(null, "All", total)}
      {origins.map((name) => tab(name, name, counts.get(name) ?? 0))}
    </fieldset>
  );
};

export const OrderMenu = ({
  value,
  onValueChange,
}: {
  value: WorkbenchOrder;
  onValueChange: (value: WorkbenchOrder) => void;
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
        onValueChange={(next: WorkbenchOrder) => {
          onValueChange(next);
        }}
      >
        <DropdownMenuRadioItem value="oldest">
          Oldest first
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="newest">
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
}) => (
  <ListboxItem
    value={entry.id}
    label={entry.title}
    className="group/row flex h-21 cursor-default items-center gap-3.5 rounded-md p-2 outline-none hover:bg-highlight data-highlighted:focus-visible:focus-ring data-selected:bg-selection data-selected:inset-ring-1 data-selected:inset-ring-selected-ring"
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
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-body-sm font-medium">
          {entry.title}
        </span>
        <time
          dateTime={entry.createdAt}
          className="w-7 shrink-0 text-right font-mono text-caption text-subtle-foreground group-data-selected/row:text-muted-foreground"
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
