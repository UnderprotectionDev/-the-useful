import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { noop } from "@tanstack/react-query";
import {
  getRouteApi,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import type { ReactNode, Ref } from "react";

import { ContentError } from "@/components/layout/content-state";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DisplayIcon,
  FilterIcon,
  SearchGlassIcon,
} from "@/components/ui/icons";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewItem } from "@/features/items/public";
import { itemTypes, validityLabels } from "@/features/items/schemas";
import type {
  AllItemCounts,
  AllItemsFilter,
  ItemOrder,
} from "@/features/items/schemas";
import { cn } from "@/lib/utils";

const countFormat = new Intl.NumberFormat("en");
const route = getRouteApi("/_owner/all-items");

// Narrows the list in place. The URL owns the query; the field only holds
// what is typed until the debounce writes it there.
const AllItemsSearch = ({
  query = "",
  inputRef,
}: {
  query?: string;
  inputRef?: Ref<HTMLInputElement>;
}) => {
  const navigate = useNavigate();
  const [value, setValue] = useState(query);
  const [seen, setSeen] = useState(query);
  const [sent, setSent] = useState(query);
  if (query !== seen) {
    setSeen(query);
    // Clear search, Back and links replace the text; an answer to this field's
    // own write must not undo later keystrokes.
    if (query !== sent) {
      setSent(query);
      setValue(query);
    }
  }
  const debouncer = useDebouncer(
    (text: string) => {
      const next = text.trim();
      setSent(next);
      navigate({
        to: "/all-items",
        search: (previous) => ({
          ...previous,
          query: next === "" ? undefined : next,
          item: undefined,
        }),
        replace: true,
        resetScroll: false,
      }).catch(noop);
    },
    { wait: 200 }
  );
  return (
    <search className="min-w-0 flex-1 sm:w-70 sm:flex-none">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          debouncer.flush();
        }}
      >
        <InputGroup className="bg-transparent">
          <InputGroupAddon className="pl-2.5">
            <SearchGlassIcon
              aria-hidden="true"
              className="size-3.5 text-subtle-foreground"
            />
          </InputGroupAddon>
          <InputGroupInput
            ref={inputRef}
            type="search"
            aria-label="Search titles and descriptions"
            placeholder="Search titles and descriptions"
            maxLength={300}
            autoComplete="off"
            value={value}
            className="pl-2! text-body-sm text-ellipsis placeholder:text-subtle-foreground [&::-webkit-search-cancel-button]:hidden"
            onChange={(event) => {
              setValue(event.target.value);
              debouncer.maybeExecute(event.target.value);
            }}
          />
        </InputGroup>
      </form>
    </search>
  );
};

const AllItemsHeader = ({
  total,
  query,
  inputRef,
}: {
  total?: number;
  query?: string;
  inputRef?: Ref<HTMLInputElement>;
}) => {
  const newItem = useNewItem();
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-4">
      <div className="flex items-baseline gap-3">
        <h1
          id="all-items-title"
          tabIndex={-1}
          className="font-sans text-h2 font-bold"
        >
          All Items
        </h1>
        {total !== undefined && (
          <span className="font-mono text-body text-subtle-foreground">
            {countFormat.format(total)}
          </span>
        )}
      </div>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <AllItemsSearch query={query} inputRef={inputRef} />
        <Button
          disabled={newItem === null}
          className="h-8 gap-1.5 px-3 font-semibold"
          {...newItem}
        >
          <Plus aria-hidden="true" className="size-3.5 stroke-[2.25]" />
          New Item
        </Button>
      </div>
    </header>
  );
};

const tabs: { value: AllItemsFilter | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  ...itemTypes.map((type) => ({ value: type, label: type })),
];

export const filterCount = (
  counts: AllItemCounts,
  value: AllItemsFilter | undefined
) => {
  if (value === undefined) {
    return counts.current;
  }
  return value === "deprecated" ? counts.deprecated : counts.types[value];
};

interface ListParams {
  type?: AllItemsFilter;
  order?: ItemOrder;
  query?: string;
}

const TypeTab = ({
  value,
  label,
  counts,
  params: { type, order, query },
  muted = false,
}: {
  value: AllItemsFilter | undefined;
  label: string;
  counts?: AllItemCounts;
  params: ListParams;
  muted?: boolean;
}) => {
  const selected = value === type;
  return (
    <Link
      to="/all-items"
      search={{ type: value, order, query }}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-sm px-2.5 font-sans text-label transition-colors outline-none hover:bg-highlight focus-visible:focus-ring",
        muted ? "text-subtle-foreground" : "text-muted-foreground",
        selected &&
          "bg-selection font-semibold text-foreground hover:bg-selection"
      )}
    >
      {label}
      {counts && (
        <span
          className={cn(
            "font-mono text-xs leading-4 font-normal",
            selected ? "text-muted-foreground" : "text-subtle-foreground"
          )}
        >
          {countFormat.format(filterCount(counts, value))}
        </span>
      )}
    </Link>
  );
};

const orderLabels = {
  newest: "Newest first",
  oldest: "Oldest first",
} satisfies Record<ItemOrder, string>;

const viewControl =
  "h-7 gap-1.5 px-[11px] font-normal inset-ring-border [&_svg]:text-subtle-foreground";

const DisplayMenu = ({ type, order = "newest", query }: ListParams) => {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="sm" className={viewControl} />}
      >
        <DisplayIcon aria-hidden="true" />
        Display
        <span aria-hidden="true" className="h-3 w-px bg-divider" />
        <span className="text-[12px] leading-4 text-subtle-foreground">
          {order === "newest" ? "Newest" : "Oldest"} · by date
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuRadioGroup
          value={order}
          onValueChange={(value: ItemOrder) => {
            navigate({
              to: "/all-items",
              search: {
                type,
                order: value === "newest" ? undefined : value,
                query,
              },
            }).catch(noop);
          }}
        >
          {(["newest", "oldest"] as const).map((value) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {orderLabels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

// Search owns every Item filter, so Filter carries this list there.
const FilterLink = ({ type, query }: ListParams) => (
  <Button
    nativeButton={false}
    variant="outline"
    size="sm"
    className={viewControl}
    render={
      <Link
        to="/search"
        search={
          type === "deprecated"
            ? { query, includeDeprecated: true, validity: "deprecated" }
            : { query, itemType: type }
        }
        aria-label="Filter in Search"
      />
    }
  >
    <FilterIcon aria-hidden="true" />
    Filter
  </Button>
);

// The header and controls stay in place while the content below them loads,
// fails or comes back empty (Paper 17.1). Kept apart from the All Items view:
// the route's pending and error states load with the route definition, while
// the view itself is code-split.
export const AllItemsFrame = ({
  total,
  counts,
  params,
  inputRef,
  children,
}: {
  total?: number;
  counts?: AllItemCounts;
  params: ListParams;
  inputRef?: Ref<HTMLInputElement>;
  children: ReactNode;
}) => (
  <section aria-labelledby="all-items-title" className="flex flex-col">
    <AllItemsHeader total={total} query={params.query} inputRef={inputRef} />
    <nav
      aria-label="Item types"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-divider pb-3"
    >
      <div
        className={cn(
          "flex min-w-0 items-center overflow-x-auto",
          counts ? "gap-4" : "gap-1"
        )}
      >
        {tabs.map(({ value, label }) => (
          <TypeTab
            key={label}
            value={value}
            label={label}
            counts={counts}
            params={params}
          />
        ))}
        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-divider" />
        <TypeTab
          value="deprecated"
          label={validityLabels.deprecated}
          counts={counts}
          params={params}
          muted
        />
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-2">
        <FilterLink {...params} />
        <DisplayMenu {...params} />
      </div>
    </nav>
    {children}
  </section>
);

// Widths of the title, description, type and path bars, row by row.
const skeletonGroups = [
  {
    label: 48,
    range: 72,
    rows: [
      [220, 420, 72, 180],
      [180, 360, 96, 140],
      [240, 300, 96, 200],
    ],
  },
  {
    label: 72,
    range: 64,
    rows: [
      [200, 380, 72, 160],
      [160, 400, 80, 180],
      [210, 340, 72, 150],
    ],
  },
] as const;

const Bar = ({
  width,
  strong = false,
}: {
  width: number;
  strong?: boolean;
}) => (
  <Skeleton
    className={cn("h-2.5 max-w-full rounded-xs", strong && "bg-selection")}
    style={{ width }}
  />
);

// Rows of All Items without their content; no invented Items.
export const AllItemsSkeleton = () => (
  <>
    <output className="sr-only">Loading Items…</output>
    <div aria-hidden="true" className="flex flex-col gap-0.5 pt-1 pb-2">
      {skeletonGroups.map(({ label, range, rows }, group) => (
        <div key={label}>
          <div className="flex h-11 items-center gap-2.5 px-3 pt-2">
            <Bar width={label} strong />
            <span className="h-px flex-1 bg-divider" />
            <Bar width={range} />
          </div>
          <div className="flex translate-y-0.5 flex-col gap-0.5">
            {rows.map(([title, description, type, path], row) => (
              <div
                key={title}
                className={cn(
                  "flex h-20 items-center gap-4 px-3 lg:gap-6",
                  group === 1 && row === 2 && "opacity-60"
                )}
              >
                <Skeleton className="hidden h-15 w-28 shrink-0 rounded-sm sm:block" />
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <Bar width={title} strong />
                  <Bar width={description} />
                </div>
                <div className="hidden w-30 shrink-0 lg:block">
                  <Bar width={type} />
                </div>
                <div className="hidden w-68 shrink-0 items-center gap-2 lg:flex">
                  <Skeleton className="size-2 rounded-full bg-selection" />
                  <Bar width={path} />
                </div>
                <div className="flex w-18 shrink-0 justify-end">
                  <Bar width={20} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </>
);

export const AllItemsLoading = () => (
  <AllItemsFrame params={route.useSearch()}>
    <AllItemsSkeleton />
  </AllItemsFrame>
);

export const AllItemsLoadError = ({
  pending,
  onRetry,
}: {
  pending?: boolean;
  onRetry: () => void;
}) => (
  <ContentError
    title="Couldn’t load Items"
    description="Retry keeps your current view."
    pending={pending}
    onRetry={onRetry}
  />
);

export const AllItemsError = () => {
  const router = useRouter();
  return (
    <AllItemsFrame params={route.useSearch()}>
      <AllItemsLoadError
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </AllItemsFrame>
  );
};
