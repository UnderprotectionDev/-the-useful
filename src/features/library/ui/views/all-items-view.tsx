import {
  noop,
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Copy,
  Ellipsis,
  Eye,
  Link2,
  SlidersHorizontal,
  Trash2,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast, useToastManager } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { spaceColor } from "@/features/collections/public";
import {
  copyOriginal,
  ItemDialog,
  ItemThumbnail,
  itemAge,
  itemSourceLabel,
  opensInPlace,
  quickCopyBlocks,
} from "@/features/items/public";
import { itemTypes, validityLabels } from "@/features/items/schemas";
import type {
  AllItemCounts,
  AllItemsFilter,
  AllItemSummary,
  GalleryItemPreview,
  ItemOrder,
  MovedItemNotice,
} from "@/features/items/schemas";
import { allItemsOptions } from "@/features/library/queries";
import { AllItemsHeader } from "@/features/library/ui/components/all-items-states";
import { useIsInvalidated } from "@/hooks/use-is-invalidated";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const emptyCounts: AllItemCounts = {
  total: 0,
  current: 0,
  deprecated: 0,
  types: {
    Reference: 0,
    Recipe: 0,
    "Reusable Part": 0,
    Principle: 0,
    Note: 0,
  },
};

const countFormat = new Intl.NumberFormat("en");
const dayMs = 86_400_000;
const weekday = new Intl.DateTimeFormat("en", {
  weekday: "short",
  timeZone: "UTC",
});
const monthShort = new Intl.DateTimeFormat("en", {
  month: "short",
  timeZone: "UTC",
});
const monthLong = new Intl.DateTimeFormat("en", {
  month: "long",
  timeZone: "UTC",
});

const utcDay = (time: number) => Math.floor(time / dayMs);
const dayLabel = (day: number) => {
  const date = new Date(day * dayMs);
  return `${weekday.format(date)} ${date.getUTCDate()} ${monthShort.format(date)}`;
};

interface DateGroup {
  key: string;
  label: string;
  range: string;
  items: (AllItemSummary | MovedItemNotice)[];
}

// Reading-index groups: Today, Yesterday, the rest of this month, then one
// group per earlier month. Dates are read in UTC like every other date.
const groupByDate = (items: DateGroup["items"], now: number) => {
  const today = utcDay(now);
  const current = new Date(now);
  const groups: DateGroup[] = [];
  for (const entry of items) {
    const created = Date.parse(entry.createdAt);
    const day = utcDay(created);
    const date = new Date(created);
    const sameMonth =
      date.getUTCFullYear() === current.getUTCFullYear() &&
      date.getUTCMonth() === current.getUTCMonth();
    let key: string;
    let label: string;
    let range: string;
    if (day >= today) {
      [key, label, range] = ["today", "Today", dayLabel(today)];
    } else if (day === today - 1) {
      [key, label, range] = ["yesterday", "Yesterday", dayLabel(today - 1)];
    } else if (sameMonth) {
      const month = monthShort.format(current);
      const last = new Date((today - 2) * dayMs).getUTCDate();
      [key, label, range] = [
        "month",
        `Earlier in ${monthLong.format(current)}`,
        last === 1 ? `1 ${month}` : `1–${last} ${month}`,
      ];
    } else {
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth();
      const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      key = `${year}-${month}`;
      label =
        year === current.getUTCFullYear()
          ? monthLong.format(date)
          : `${monthLong.format(date)} ${year}`;
      range = `1–${lastDay} ${monthShort.format(date)}`;
    }
    const group = groups.at(-1);
    if (group?.key === key) {
      group.items.push(entry);
    } else {
      groups.push({ key, label, range, items: [entry] });
    }
  }
  return groups;
};

const tabs: { value: AllItemsFilter | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  ...itemTypes.map((type) => ({ value: type, label: type })),
];

const filterCount = (
  counts: AllItemCounts,
  value: AllItemsFilter | undefined
) => {
  if (value === undefined) {
    return counts.current;
  }
  return value === "deprecated" ? counts.deprecated : counts.types[value];
};

const TypeTab = ({
  value,
  label,
  count,
  current,
  order,
  muted = false,
}: {
  value: AllItemsFilter | undefined;
  label: string;
  count: number;
  current: AllItemsFilter | undefined;
  order: ItemOrder | undefined;
  muted?: boolean;
}) => {
  const selected = value === current;
  return (
    <Link
      to="/all-items"
      search={{ type: value, order }}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-sm px-2.5 font-sans text-body-sm transition-colors outline-none hover:bg-highlight focus-visible:focus-ring",
        muted ? "text-subtle-foreground" : "text-muted-foreground",
        selected &&
          "bg-selection font-semibold text-foreground hover:bg-selection"
      )}
    >
      {label}
      <span
        className={cn(
          "font-mono text-xs leading-4 font-normal",
          selected ? "text-muted-foreground" : "text-subtle-foreground"
        )}
      >
        {countFormat.format(count)}
      </span>
    </Link>
  );
};

const orderLabels = {
  newest: "Newest first",
  oldest: "Oldest first",
} satisfies Record<ItemOrder, string>;

const DisplayMenu = ({
  type,
  order,
}: {
  type: AllItemsFilter | undefined;
  order: ItemOrder;
}) => {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-2 border-border px-2.5 font-sans text-body-sm font-normal text-muted-foreground"
          />
        }
      >
        <SlidersHorizontal aria-hidden="true" />
        <span className="text-foreground">Display</span>
        <span aria-hidden="true" className="h-3.5 w-px bg-divider" />
        <span className="font-mono text-xs leading-4 text-subtle-foreground">
          {order === "newest" ? "Newest" : "Oldest"} · by date
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuRadioGroup
          value={order}
          onValueChange={(value: ItemOrder) => {
            navigate({
              to: "/all-items",
              search: { type, order: value === "newest" ? undefined : value },
            }).catch(noop);
          }}
        >
          {(["newest", "oldest"] as const).map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {orderLabels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const copyLink = async (id: string) => {
  try {
    await navigator.clipboard.writeText(
      new URL(`/items/${id}`, window.location.origin).href
    );
    toast.add({ title: "Link copied", type: "success" });
  } catch {
    toast.add({ title: "Unable to copy link", type: "error" });
  }
};

// Copies the Item's Content the way Copy does in its detail: every quick-copy
// block, joined, so an agent receives the whole Item.
const CopyForAgent = ({ id, title }: { id: string; title: string }) => {
  const client = useQueryClient();
  const copy = async () => {
    try {
      const data = await client.query(
        rpcQuery.items.detail.queryOptions({ input: { id } })
      );
      const text = quickCopyBlocks(
        data.content,
        data.itemType === "Reusable Part"
      )
        .map((block) => block.text)
        .join("\n\n");
      await copyOriginal(text === "" ? data.title : text);
    } catch {
      toast.add({ title: "Unable to copy", type: "error" });
    }
  };
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Copy ${title} for agent`}
            className="bg-pressed hover:bg-pressed"
            onClick={() => {
              void copy();
            }}
          />
        }
      >
        <Copy aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent side="top">Copy for agent</TooltipContent>
    </Tooltip>
  );
};

const RowMenu = ({ id, title }: { id: string; title: string }) => {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${title}`}
          />
        }
      >
        <Ellipsis aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem
          onClick={() => {
            navigate({
              to: ".",
              search: (previous) => ({ ...previous, item: id }),
              resetScroll: false,
            }).catch(noop);
          }}
        >
          <Eye aria-hidden="true" />
          Open
        </DropdownMenuItem>
        <DropdownMenuItem
          render={<Link to="/items/$itemId" params={{ itemId: id }} />}
        >
          <SquareArrowOutUpRight aria-hidden="true" />
          Open as page
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            void copyLink(id);
          }}
        >
          <Link2 aria-hidden="true" />
          Copy link
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const PathCell = ({ memberships }: Pick<AllItemSummary, "memberships">) => {
  const [first, ...rest] = memberships;
  if (!first) {
    return (
      <span className="flex min-w-0 items-center gap-2 font-sans text-xs leading-4 text-subtle-foreground">
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-[2px] border border-border-badge"
        />
        No collections · in Inbox
      </span>
    );
  }
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(first.path.split(" / ")[0] ?? ""),
  };
  return (
    <span className="flex min-w-0 items-center gap-2" style={ink}>
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-[2px] bg-(--space-ink)"
      />
      <span className="truncate font-mono text-xs leading-4 text-(--space-ink)">
        {first.path}
      </span>
      {rest.length > 0 && (
        <span
          className="flex h-5 shrink-0 items-center rounded-xs bg-secondary px-1.5 font-mono text-caption text-muted-foreground"
          title={rest.map(({ path }) => path).join("\n")}
        >
          <span aria-hidden="true">+{rest.length}</span>
          <span className="sr-only">
            Also in {rest.map(({ path }) => path).join(", ")}
          </span>
        </span>
      )}
    </span>
  );
};

const ItemRow = ({
  entry,
  preview,
  now,
  selected,
  onOpen,
}: {
  entry: AllItemSummary;
  preview: GalleryItemPreview | undefined;
  now: number;
  selected: boolean;
  onOpen: (id: string) => void;
}) => {
  const source = itemSourceLabel(preview);
  const deprecated = entry.validity === "deprecated";
  return (
    <li
      className={cn(
        "group relative flex h-20 items-center gap-4 rounded-md px-3 transition-colors focus-within:bg-highlight hover:bg-highlight lg:gap-6",
        selected &&
          "bg-selection inset-ring-1 inset-ring-ring hover:bg-selection"
      )}
    >
      <div className="hidden shrink-0 sm:block">
        <ItemThumbnail
          entry={entry}
          preview={preview}
          className={cn("h-15 w-28", deprecated && "opacity-70")}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <Link
            to="/items/$itemId"
            params={{ itemId: entry.id }}
            data-item-card={entry.id}
            className={cn(
              "truncate font-sans text-base leading-5.5 font-semibold tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:focus-ring",
              deprecated && "text-muted-foreground"
            )}
            onClick={(event) => {
              if (opensInPlace(event)) {
                event.preventDefault();
                onOpen(entry.id);
              }
            }}
          >
            {entry.title}
          </Link>
          {source !== undefined && (
            <span className="shrink-0 truncate font-mono text-xs leading-4 text-subtle-foreground">
              {source}
            </span>
          )}
          {deprecated && (
            <span className="flex h-5 shrink-0 items-center rounded-full border border-border-badge px-2 text-caption font-medium text-muted-foreground">
              {validityLabels.deprecated}
            </span>
          )}
        </div>
        {entry.description !== null && entry.description !== "" && (
          <p className="truncate font-sans text-sm leading-5 text-muted-foreground">
            {entry.description}
          </p>
        )}
      </div>
      <span className="hidden w-30 shrink-0 font-sans text-body-sm text-subtle-foreground lg:block">
        {entry.itemType ?? "No type"}
      </span>
      <div className="hidden w-68 shrink-0 lg:block">
        <PathCell memberships={entry.memberships} />
      </div>
      <div className="relative z-10 flex h-7 w-18 shrink-0 items-center justify-end gap-1">
        <time
          dateTime={entry.createdAt}
          className="font-mono text-xs leading-4 text-subtle-foreground group-focus-within:hidden group-hover:hidden"
        >
          {itemAge(entry.createdAt, now)}
        </time>
        <div className="hidden items-center gap-1 group-focus-within:flex group-hover:flex has-data-popup-open:flex">
          <CopyForAgent id={entry.id} title={entry.title} />
          <RowMenu id={entry.id} title={entry.title} />
        </div>
      </div>
    </li>
  );
};

const GroupHeader = ({
  group,
  first,
}: {
  group: DateGroup;
  first: boolean;
}) => (
  <div
    className={cn(
      "flex items-center gap-2.5 px-3",
      first ? "h-11 pt-2" : "h-14 pt-5"
    )}
  >
    <h2 className="font-sans text-body-sm font-semibold">{group.label}</h2>
    <span className="font-mono text-xs leading-4 text-subtle-foreground">
      {group.items.filter((entry) => "memberships" in entry).length}
    </span>
    <span aria-hidden="true" className="h-px flex-1 bg-divider" />
    <span className="font-mono text-xs leading-4 text-subtle-foreground">
      {group.range}
    </span>
  </div>
);

// Load the next page as the footer nears the viewport.
const LoadMore = ({
  shown,
  total,
  hasNext,
  pending,
  onLoad,
}: {
  shown: number;
  total: number;
  hasNext: boolean;
  pending: boolean;
  onLoad: () => void;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting === true) {
          onLoad();
        }
      },
      { rootMargin: "400px 0px" }
    );
    if (node && hasNext) {
      observer.observe(node);
    }
    return () => {
      observer.disconnect();
    };
  }, [hasNext, onLoad]);
  return (
    <div
      ref={ref}
      className="flex h-14 items-center justify-center border-t border-divider font-mono text-xs leading-4 text-subtle-foreground"
    >
      {hasNext ? (
        <output>
          {pending
            ? "Loading more Items…"
            : `Showing ${countFormat.format(shown)} of ${countFormat.format(total)} · loads as you scroll`}
        </output>
      ) : (
        <span>
          Showing {countFormat.format(shown)} of {countFormat.format(total)}
        </span>
      )}
    </div>
  );
};

const MovedItemRow = ({ title }: { title: string }) => (
  <li className="flex min-h-12 items-center gap-3 rounded-md border border-divider px-3 py-1.5 sm:gap-6">
    <span className="grid w-14 shrink-0 place-items-center text-subtle-foreground md:w-28">
      <Trash2 aria-hidden="true" className="size-4" />
    </span>
    <div className="min-w-0 space-y-0.5 text-caption text-subtle-foreground">
      <p className="wrap-anywhere">
        <span className="font-semibold text-muted-foreground">{title}</span> ·
        moved to Trash
      </p>
      <p>Kept in Trash until you delete it permanently.</p>
    </div>
  </li>
);

const useMovedItemRows = (
  items: AllItemSummary[],
  type?: AllItemsFilter,
  order?: ItemOrder
) => {
  const { toasts } = useToastManager<{ movedItem?: MovedItemNotice }>();
  const rows = new Map<string, AllItemSummary | MovedItemNotice>();
  for (const { type: toastType, data, transitionStatus } of toasts) {
    if (
      toastType !== "trash" ||
      transitionStatus === "ending" ||
      data?.movedItem === undefined
    ) {
      continue;
    }
    const item = data.movedItem;
    const filter =
      item.validity === "deprecated" ? "deprecated" : item.itemType;
    if (type === filter || (type === undefined && filter !== "deprecated")) {
      rows.set(item.id, item);
    }
  }
  if (rows.size === 0) {
    return items;
  }
  for (const item of items) {
    rows.set(item.id, item);
  }
  const direction = order === "oldest" ? 1 : -1;
  // oxlint-disable-next-line unicorn/no-array-sort -- Sort a new array for the ES2022 target.
  return [...rows.values()].sort(
    (first, second) =>
      direction *
      (first.createdAt.localeCompare(second.createdAt) ||
        first.id.localeCompare(second.id))
  );
};

export const AllItemsView = ({
  type,
  order,
  item,
}: {
  type?: AllItemsFilter;
  order?: ItemOrder;
  item?: string;
}) => {
  const navigate = useNavigate();
  const options = allItemsOptions({ type, order });
  const invalidated = useIsInvalidated(options.queryKey);
  const {
    data,
    dataUpdatedAt: now,
    isRefetchError,
    fetchStatus,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useSuspenseInfiniteQuery(options);
  const items = data.pages.flatMap((page) => page.items);
  const previews = new Map(
    data.pages.flatMap((page) => page.gallery).map((entry) => [entry.id, entry])
  );
  const counts = data.pages[0]?.counts ?? emptyCounts;
  const open = (id: string | undefined, replace = false) => {
    navigate({
      to: "/all-items",
      search: (previous) => ({ ...previous, item: id }),
      replace,
      resetScroll: false,
    }).catch(noop);
  };
  const index = items.findIndex((entry) => entry.id === item);
  const step = (offset: number) => {
    const target = index === -1 ? undefined : items.at(index + offset);
    return index + offset >= 0 && target
      ? () => {
          open(target.id, true);
        }
      : undefined;
  };
  const shownItems = useMovedItemRows(items, type, order);
  const groups = groupByDate(shownItems, now);
  let list: ReactNode;
  if (isRefetchError) {
    list = (
      <RetryAlert
        message="Unable to refresh Items."
        pending={isFetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  } else if (invalidated && fetchStatus !== "idle") {
    list = (
      <output className="py-6 text-body-sm text-muted-foreground">
        Loading Items…
      </output>
    );
  } else if (groups.length === 0) {
    list = (
      <div className="flex flex-col items-center gap-2 py-24 text-center">
        <h2 className="font-sans text-title font-semibold">No Items yet</h2>
        <p className="font-sans text-body text-muted-foreground">
          {type === undefined
            ? "Use New Item, paste content, or drop a file to capture."
            : `No ${type === "deprecated" ? "Deprecated" : type} Items in your Library.`}
        </p>
      </div>
    );
  } else {
    list = (
      <>
        <div className="flex flex-col gap-0.5 pt-1 pb-2">
          {groups.map((group, position) => (
            <section key={group.key} aria-label={group.label}>
              <GroupHeader group={group} first={position === 0} />
              <ul
                aria-label={`${group.label} Items`}
                className="flex flex-col gap-0.5"
              >
                {group.items.map((entry) =>
                  "memberships" in entry ? (
                    <ItemRow
                      key={entry.id}
                      entry={entry}
                      preview={previews.get(entry.id)}
                      now={now}
                      selected={entry.id === item}
                      onOpen={open}
                    />
                  ) : (
                    <MovedItemRow key={entry.id} title={entry.title} />
                  )
                )}
              </ul>
            </section>
          ))}
        </div>
        <LoadMore
          shown={items.length}
          total={filterCount(counts, type)}
          hasNext={hasNextPage}
          pending={isFetchingNextPage}
          onLoad={() => {
            if (!isFetchingNextPage) {
              void fetchNextPage();
            }
          }}
        />
      </>
    );
  }
  return (
    <section aria-labelledby="all-items-title" className="flex flex-col">
      <AllItemsHeader total={counts.total} type={type} />
      <nav
        aria-label="Item types"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-divider pb-3"
      >
        <div className="flex min-w-0 items-center gap-4 overflow-x-auto">
          {tabs.map(({ value, label }) => (
            <TypeTab
              key={label}
              value={value}
              label={label}
              count={filterCount(counts, value)}
              current={type}
              order={order}
            />
          ))}
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-divider" />
          <TypeTab
            value="deprecated"
            label={validityLabels.deprecated}
            count={counts.deprecated}
            current={type}
            order={order}
            muted
          />
        </div>
        <DisplayMenu type={type} order={order ?? "newest"} />
      </nav>
      {list}
      <ItemDialog
        itemId={item}
        origin={<span className="text-foreground">All Items</span>}
        pager={
          index === -1
            ? undefined
            : {
                name: "All Items",
                label: `${index + 1} of ${countFormat.format(filterCount(counts, type))}`,
                previous: step(-1),
                next: step(1),
              }
        }
        onClose={() => {
          open(undefined);
        }}
      />
    </section>
  );
};
