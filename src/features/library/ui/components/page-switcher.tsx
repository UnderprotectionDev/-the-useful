import { Link, useHydrated } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import {
  File,
  FileText,
  Folder,
  Image,
  ListChecks,
  Package,
  Pin,
  Search,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactElement } from "react";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { spaceColor } from "@/features/collections/public";
import type { PinnedItem } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

const itemIcons: Record<NonNullable<PinnedItem["itemType"]>, LucideIcon> = {
  Reference: Image,
  Recipe: ListChecks,
  "Reusable Part": Package,
  Principle: Pin,
  Note: FileText,
};

export interface OpenPage {
  id: string;
  title: string;
  // Space first; null for Inbox Items and pages outside the Library.
  path: string | null;
  section?: string;
  kind: "Collection" | "Page" | PinnedItem["itemType"];
  link: Pick<LinkProps, "to" | "params" | "search">;
  current?: boolean;
  // Pinned pages stay open, so they cannot be closed from the list.
  onClose?: () => void;
}

type Filter = "open" | "pinned" | "recent";

const PageRow = ({
  page,
  highlighted,
  onOpen,
  onClosed,
}: {
  page: OpenPage;
  highlighted: boolean;
  onOpen: () => void;
  onClosed: () => void;
}) => {
  const [space, ...parents] = page.path?.split(" / ") ?? [];
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink":
      space === undefined ? "var(--muted-foreground)" : spaceColor(space),
  };
  let Icon: LucideIcon = File;
  if (page.kind === "Collection") {
    Icon = Folder;
  } else if (page.kind !== "Page" && page.kind !== null) {
    Icon = itemIcons[page.kind];
  }
  return (
    <li style={ink} className="relative">
      <Link
        {...page.link}
        data-page-link=""
        data-space-row={page.current === true ? "tinted" : ""}
        onClick={onOpen}
        className={cn(
          "group/page flex items-center gap-3 rounded-[10px] border border-transparent px-2.5 py-[9px] outline-none hover:bg-highlight focus-visible:border-selected-ring focus-visible:bg-selection",
          page.onClose && "pr-10",
          highlighted && "border-selected-ring bg-selection",
          page.current === true &&
            "rounded-sm border-(--space-ink)/45 bg-(--space-ink)/16 hover:bg-(--space-ink)/16"
        )}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-(--space-ink)/20 text-(--space-ink)">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body leading-[21px] font-semibold">
            {page.title}
          </span>
          <span className="truncate text-[12px] leading-[17px] text-muted-foreground">
            {space === undefined ? (
              (page.section ?? "Library")
            ) : (
              <>
                <span className="space-text">{space}</span>
                {parents.map((parent) => ` / ${parent}`).join("")}
              </>
            )}
          </span>
        </span>
        {page.current === true ? (
          <span className="text-label space-text">Current</span>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "text-label",
              !highlighted && "hidden group-focus-visible/page:inline"
            )}
          >
            Open
          </span>
        )}
      </Link>
      {page.onClose && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="absolute top-1/2 right-1.5 -translate-y-1/2 text-subtle-foreground"
          aria-label={`Close ${page.title}`}
          onClick={() => {
            page.onClose?.();
            onClosed();
          }}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </li>
  );
};

const PageList = ({
  label,
  pages,
  highlighted,
  onOpen,
  onClosed,
}: {
  label: string;
  pages: OpenPage[];
  highlighted?: string;
  onOpen: () => void;
  onClosed: () => void;
}) => (
  <ul aria-label={label} className="flex flex-col gap-1.5">
    {pages.map((page) => (
      <PageRow
        key={page.id}
        page={page}
        highlighted={page.id === highlighted}
        onOpen={onOpen}
        onClosed={onClosed}
      />
    ))}
  </ul>
);

const emptyText: Record<Filter, string> = {
  open: "No open pages",
  pinned: "No pinned pages",
  recent: "No recently closed pages",
};

// Paper 00.1: one list of pages, opened on Open from the right of the top bar
// and on Pinned from the pin icon.
export const PageSwitcher = ({
  trigger,
  initialFilter,
  align,
  open: openPages,
  pinned,
  recent,
  lastUsed,
}: {
  trigger: ReactElement;
  initialFilter: "open" | "pinned";
  align: "start" | "end";
  open: OpenPage[];
  pinned: OpenPage[];
  recent: OpenPage[];
  lastUsed?: string;
}) => {
  const hydrated = useHydrated();
  const [shown, setShown] = useState(false);
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);

  const term = query.trim().toLocaleLowerCase("en");
  const source = { open: openPages, pinned, recent }[filter];
  const pages = source.filter(({ title, path, section }) =>
    `${path ?? section ?? ""} / ${title}`.toLocaleLowerCase("en").includes(term)
  );
  const last =
    filter === "open" && term === ""
      ? (pages.find(({ current }) => current === true) ??
        pages.find(({ id }) => id === lastUsed))
      : undefined;
  const others = pages.filter((page) => page !== last);
  const closable = others.filter(({ onClose }) => onClose);
  const highlighted = last ? undefined : others[0]?.id;

  const changeOpen = (next: boolean) => {
    setShown(next);
    if (next) {
      setFilter(initialFilter);
      setQuery("");
    }
  };
  const rowProps = {
    onOpen: () => {
      setShown(false);
    },
    // The closed row takes its button with it, so focus returns to the search.
    onClosed: () => {
      input.current?.focus();
    },
  };
  const moveFocus = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    const links = [
      ...(popup.current?.querySelectorAll<HTMLElement>("[data-page-link]") ??
        []),
    ];
    const index = links.findIndex((link) => link.matches(":focus"));
    event.preventDefault();
    if (event.key === "ArrowUp" && index <= 0) {
      input.current?.focus();
    } else {
      links[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
    }
  };

  return (
    <Popover open={shown} onOpenChange={changeOpen}>
      <PopoverTrigger disabled={!hydrated} render={trigger} />
      <PopoverContent
        ref={popup}
        aria-label="Pages"
        align={align}
        alignOffset={align === "end" ? 10 : -7}
        initialFocus={input}
        onKeyDown={moveFocus}
        className="max-h-(--available-height) w-[484px] max-w-[calc(100vw-16px)] gap-1.5 rounded-lg border border-border-raised p-3 font-mono shadow-[0_12px_30px_#00000088]"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            popup.current
              ?.querySelector<HTMLElement>("[data-page-link]")
              ?.click();
          }}
        >
          <InputGroup className="h-[39px] gap-[9px] bg-transparent px-3">
            <InputGroupAddon className="p-0 text-foreground">
              <Search aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              ref={input}
              value={query}
              aria-label="Find a page"
              placeholder="Find a page…"
              autoComplete="off"
              className="px-0 text-[14px]"
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </InputGroup>
        </form>
        <div className="shrink-0 border-b py-1">
          <ToggleGroup
            aria-label="Show pages"
            size="sm"
            className="gap-[9px]"
            value={[filter]}
            onValueChange={([next]) => {
              if (next === "open" || next === "pinned" || next === "recent") {
                setFilter(next);
              }
            }}
          >
            {(
              [
                ["open", `Open ${openPages.length}`],
                ["pinned", `Pinned ${pinned.length}`],
                ["recent", "Recently closed"],
              ] as const
            ).map(([value, label]) => (
              <ToggleGroupItem
                key={value}
                value={value}
                className="rounded-[5px] font-normal data-pressed:bg-selection data-pressed:font-semibold"
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
          {pages.length === 0 && (
            <p className="px-2 py-4 text-label text-muted-foreground">
              {term === "" ? emptyText[filter] : `No pages match “${query}”`}
            </p>
          )}
          {last && (
            <>
              <p className="px-2 pt-2 text-[12px] leading-[17px] font-semibold text-muted-foreground">
                Last used
              </p>
              <PageList label="Last used" pages={[last]} {...rowProps} />
              {others.length > 0 && (
                <p className="px-2 pt-[7px] text-[12px] leading-[17px] font-semibold text-muted-foreground">
                  Other open pages
                </p>
              )}
              {closable.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start px-2 text-[12px] font-normal text-sidebar-foreground"
                  onClick={() => {
                    for (const page of closable) {
                      page.onClose?.();
                    }
                    rowProps.onClosed();
                  }}
                >
                  Close unpinned
                </Button>
              )}
            </>
          )}
          {others.length > 0 && (
            <PageList
              label={
                {
                  open: last ? "Other open pages" : "Open pages",
                  pinned: "Pinned pages",
                  recent: "Recently closed pages",
                }[filter]
              }
              pages={others}
              highlighted={highlighted}
              {...rowProps}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
