import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  Ellipsis,
  Eye,
  RotateCw,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const collections = [
  { value: "skills", label: "Skills", swatch: "bg-space-mint" },
  { value: "prompts", label: "Prompts", swatch: "bg-space-mint" },
  { value: "code-review", label: "Code review", swatch: "bg-space-cornflower" },
  { value: "type", label: "Type", swatch: "bg-space-orchid" },
];

const Swatch = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={cn("size-3.5 rounded-xs", className)} />
);

const stats = [
  {
    name: "Engineering / Auth patterns",
    dot: "bg-space-cornflower",
    items: 42,
    raw: 3,
    updated: "2h ago",
  },
  {
    name: "Design / Empty states",
    dot: "bg-space-orchid",
    items: 27,
    raw: 0,
    updated: "Nov 28",
  },
  {
    name: "AI / Prompting rules",
    dot: "bg-space-mint",
    items: 18,
    raw: 5,
    updated: "Nov 21",
  },
];

const statHead = "h-10 px-0 text-caption font-medium text-subtle-foreground";

const numCol = "w-14 pl-2 text-right @[560px]:w-[90px]";

const dateCol = "w-[72px] pl-2 text-right @[560px]:w-[120px]";

const StaticTable = () => (
  <div className="@container w-full max-w-[640px] overflow-clip rounded-md border bg-card">
    <Table className="table-fixed">
      <TableHeader className="[&_tr]:border-border">
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(statHead, "pl-4")}>Collection</TableHead>
          <TableHead className={cn(statHead, numCol)}>Items</TableHead>
          <TableHead className={cn(statHead, numCol)}>Raw</TableHead>
          <TableHead className={cn(statHead, dateCol, "pr-4")}>
            Updated
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {stats.map((row) => (
          <TableRow key={row.name} className="hover:bg-transparent">
            <TableCell className="py-0 pl-4 whitespace-normal">
              <span className="flex items-center gap-2 text-body-sm">
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 shrink-0 rounded-full", row.dot)}
                />
                {row.name}
              </span>
            </TableCell>
            <TableCell className="pr-0 pl-2 font-mono text-mono-sm">
              <span className="block text-right">{row.items}</span>
            </TableCell>
            <TableCell
              className={cn(
                "pr-0 pl-2 text-right font-mono text-mono-sm",
                row.raw === 5 ? "text-warning" : "text-muted-foreground"
              )}
            >
              {row.raw}
            </TableCell>
            <TableCell className="pr-4 pl-2 text-right font-mono text-mono-sm text-muted-foreground">
              {row.updated}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

type Validity =
  | "Verified"
  | "Unspecified"
  | "Needs reverification"
  | "Deprecated";

interface Row {
  id: string;
  title: string;
  type: string;
  stance: string;
  validity: Validity;
  updated: string;
  /** ISO date backing the Updated sort. */
  updatedAt: string;
}

const initialRows: Row[] = [
  {
    id: "optimistic",
    title: "Optimistic updates with TanStack Query",
    type: "Recipe",
    stance: "Preference",
    validity: "Verified",
    updated: "2h ago",
    updatedAt: "2026-12-03T10:00",
  },
  {
    id: "never-log",
    title: "Never log raw prompts or payloads",
    type: "Principle",
    stance: "Rule",
    validity: "Verified",
    updated: "Nov 30",
    updatedAt: "2026-11-30T09:00",
  },
  {
    id: "linear",
    title: "Linear empty states",
    type: "Reference",
    stance: "Inspiration",
    validity: "Unspecified",
    updated: "Nov 28",
    updatedAt: "2026-11-28T09:00",
  },
  {
    id: "orpc",
    title: "oRPC error mapper",
    type: "Reusable Part",
    stance: "Preference",
    validity: "Needs reverification",
    updated: "Nov 21",
    updatedAt: "2026-11-21T09:00",
  },
  {
    id: "zebra",
    title: "Zebra-striped tables",
    type: "Note",
    stance: "Avoid",
    validity: "Deprecated",
    updated: "Oct 02",
    updatedAt: "2026-10-02T09:00",
  },
];

const typeOptions = [
  "Recipe",
  "Principle",
  "Reference",
  "Reusable Part",
  "Note",
];

const validityOptions: Validity[] = [
  "Verified",
  "Unspecified",
  "Needs reverification",
  "Deprecated",
];

const ValidityCell = ({ validity }: { validity: Validity }) => {
  if (validity === "Verified") {
    return (
      <span className="flex items-center gap-1.5 text-body-sm">
        <Check aria-hidden="true" className="size-3 text-success" />
        Verified
      </span>
    );
  }
  if (validity === "Needs reverification") {
    return (
      <span className="flex items-center gap-1.5 text-body-sm">
        <RotateCw aria-hidden="true" className="size-3 text-warning" />
        Needs reverification
      </span>
    );
  }
  if (validity === "Deprecated") {
    return (
      <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
        <span
          aria-hidden="true"
          className="h-[1.5px] w-2.5 bg-muted-foreground"
        />
        <span className="line-through">Deprecated</span>
      </span>
    );
  }
  return (
    <span className="text-body-sm text-subtle-foreground">Unspecified</span>
  );
};

type SortKey = "title" | "updated";

interface Sort {
  key: SortKey;
  direction: "asc" | "desc";
}

const TOTAL = 248;

const toolbarButton =
  "h-7 px-2.5 text-label font-medium bg-transparent inset-ring-1 inset-ring-border-raised hover:bg-accent";

const FilterMenu = <T extends string>({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: readonly T[];
  selected: T[];
  onChange: (next: T[]) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            "h-7 gap-1.5 border border-dashed border-border-raised px-2.5 text-label font-medium text-muted-foreground",
            selected.length > 0 && "text-foreground"
          )}
        />
      }
    >
      + {label}
      {selected.length > 0 ? (
        <span className="font-mono text-mono-sm">{selected.length}</span>
      ) : null}
    </DropdownMenuTrigger>
    <DropdownMenuContent className="w-[220px]">
      {options.map((option) => (
        <DropdownMenuCheckboxItem
          key={option}
          checked={selected.includes(option)}
          onCheckedChange={(checked) => {
            onChange(
              checked
                ? [...selected, option]
                : selected.filter((value) => value !== option)
            );
          }}
        >
          {option}
        </DropdownMenuCheckboxItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

const SortHeader = ({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: Sort | null;
  onSort: (key: SortKey) => void;
  className?: string;
}) => {
  const active = sort?.key === sortKey;
  let icon = <ChevronsUpDown aria-hidden="true" className="size-2.5" />;
  if (active) {
    icon =
      sort.direction === "asc" ? (
        <ArrowUp aria-hidden="true" className="size-2.5" />
      ) : (
        <ArrowDown aria-hidden="true" className="size-2.5" />
      );
  }
  return (
    <button
      type="button"
      onClick={() => {
        onSort(sortKey);
      }}
      className={cn(
        "-mx-1 inline-flex items-center gap-1.5 rounded-xs px-1 py-0.5 text-caption font-medium outline-none hover:text-foreground focus-visible:focus-ring",
        active ? "text-foreground" : "text-subtle-foreground",
        className
      )}
    >
      {label}
      {icon}
    </button>
  );
};

const ariaSort = (sort: Sort | null, key: SortKey) => {
  if (sort?.key !== key) {
    return "none";
  }
  return sort.direction === "asc" ? "ascending" : "descending";
};

const DataTable = () => {
  const [rows, setRows] = useState(initialRows);
  const [selected, setSelected] = useState<string[]>([
    "optimistic",
    "never-log",
  ]);
  const [query, setQuery] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [validities, setValidities] = useState<Validity[]>([]);
  const [sort, setSort] = useState<Sort | null>({
    key: "title",
    direction: "asc",
  });
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = rows.filter(
      (row) =>
        (needle === "" || row.title.toLowerCase().includes(needle)) &&
        (types.length === 0 || types.includes(row.type)) &&
        (validities.length === 0 || validities.includes(row.validity))
    );
    if (!sort) {
      return filtered;
    }
    const factor = sort.direction === "asc" ? 1 : -1;
    // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
    return [...filtered].sort((a, b) => {
      const result =
        sort.key === "title"
          ? a.title.localeCompare(b.title, "en", { sensitivity: "base" })
          : a.updatedAt.localeCompare(b.updatedAt);
      return result * factor;
    });
  }, [rows, query, types, validities, sort]);

  const visibleIds = visible.map((row) => row.id);
  const selectedVisible = visibleIds.filter((id) => selected.includes(id));
  let allState: boolean | "mixed" = false;
  if (selectedVisible.length > 0) {
    allState = selectedVisible.length === visibleIds.length ? true : "mixed";
  }

  const pageCount = Math.ceil(TOTAL / pageSize);
  const first = page * pageSize + 1;
  const last = Math.min(TOTAL, (page + 1) * pageSize);

  const onSort = (key: SortKey) => {
    setSort((current) => {
      if (current?.key !== key) {
        return { key, direction: "asc" };
      }
      return current.direction === "asc" ? { key, direction: "desc" } : null;
    });
  };

  const markVerified = () => {
    setRows((current) =>
      current.map((row) =>
        selected.includes(row.id) ? { ...row, validity: "Verified" } : row
      )
    );
    setSelected([]);
  };

  return (
    <div className="@container flex min-w-0 flex-col overflow-clip rounded-md border bg-card">
      <div className="flex min-h-[52px] shrink-0 flex-wrap items-center gap-3 border-b px-3 py-3 @[720px]:py-0">
        <InputGroup className="h-7 w-full rounded-md bg-transparent @[480px]:w-[260px]">
          <InputGroupAddon>
            <Search className="size-3.5 text-subtle-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Filter items"
            placeholder="Filter items…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            className="h-7 text-body-sm"
          />
        </InputGroup>
        <FilterMenu
          label="Type"
          options={typeOptions}
          selected={types}
          onChange={setTypes}
        />
        <FilterMenu
          label="Validity"
          options={validityOptions}
          selected={validities}
          onChange={setValidities}
        />
        <div className="hidden flex-1 @[720px]:block" />
        {selected.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <span
              aria-live="polite"
              className="font-mono text-mono-sm text-muted-foreground"
            >
              {selected.length} selected
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="sm" className={toolbarButton} />
                }
              >
                Move to…
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[220px]">
                {collections.map((item) => (
                  <DropdownMenuItem
                    key={item.value}
                    onClick={() => {
                      setSelected([]);
                    }}
                  >
                    <Swatch className={item.swatch} />
                    {item.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="sm"
              className={toolbarButton}
              onClick={markVerified}
            >
              Mark verified
            </Button>
          </div>
        ) : null}
      </div>
      <Table aria-label="Items">
        <TableHeader className="[&_tr]:border-border">
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-12 pr-0 pl-3">
              <Checkbox
                aria-label="Select all rows"
                checked={allState === true}
                indeterminate={allState === "mixed"}
                onCheckedChange={(checked) => {
                  setSelected((current) =>
                    checked
                      ? [...new Set([...current, ...visibleIds])]
                      : current.filter((id) => !visibleIds.includes(id))
                  );
                }}
                className="not-data-checked:not-data-indeterminate:border-border-raised"
              />
            </TableHead>
            <TableHead aria-sort={ariaSort(sort, "title")} className="px-0">
              <SortHeader
                label="Title"
                sortKey="title"
                sort={sort}
                onSort={onSort}
              />
            </TableHead>
            <TableHead className="hidden w-[140px] px-0 text-caption text-subtle-foreground @[560px]:table-cell">
              Type
            </TableHead>
            <TableHead className="hidden w-[130px] px-0 text-caption text-subtle-foreground @[760px]:table-cell">
              Stance
            </TableHead>
            <TableHead className="hidden w-[200px] px-0 text-caption text-subtle-foreground @[900px]:table-cell">
              Validity
            </TableHead>
            <TableHead
              aria-sort={ariaSort(sort, "updated")}
              className="hidden w-[110px] px-0 text-right @[640px]:table-cell"
            >
              <SortHeader
                label="Updated"
                sortKey="updated"
                sort={sort}
                onSort={onSort}
              />
            </TableHead>
            <TableHead className="w-14 pr-3 pl-0">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="[&_tr:last-child]:border-b [&_tr:last-child]:border-border">
          {visible.map((row) => {
            const isSelected = selected.includes(row.id);
            return (
              <TableRow
                key={row.id}
                data-state={isSelected ? "selected" : undefined}
                className="group/row"
              >
                <TableCell className="py-0 pr-0 pl-3">
                  <Checkbox
                    aria-label={`Select ${row.title}`}
                    checked={isSelected}
                    onCheckedChange={(checked) => {
                      setSelected((current) =>
                        checked
                          ? [...current, row.id]
                          : current.filter((id) => id !== row.id)
                      );
                    }}
                    className="not-data-checked:border-border-raised"
                  />
                </TableCell>
                <TableCell
                  className={cn(
                    "px-0 py-2 text-body-sm font-medium whitespace-normal",
                    row.validity === "Deprecated" && "text-muted-foreground"
                  )}
                >
                  {row.title}
                </TableCell>
                <TableCell className="hidden px-0 @[560px]:table-cell">
                  <Badge>{row.type}</Badge>
                </TableCell>
                <TableCell
                  className={cn(
                    "hidden px-0 text-body-sm @[760px]:table-cell",
                    row.stance === "Rule" && "font-semibold"
                  )}
                >
                  {row.stance}
                </TableCell>
                <TableCell className="hidden px-0 @[900px]:table-cell">
                  <ValidityCell validity={row.validity} />
                </TableCell>
                <TableCell className="hidden px-0 text-right font-mono text-mono-sm text-muted-foreground @[640px]:table-cell">
                  {row.updated}
                </TableCell>
                <TableCell className="py-0 pr-3 pl-0 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${row.title}`}
                          className="rounded-md group-hover/row:bg-popover group-hover/row:inset-ring-1 group-hover/row:inset-ring-border-raised"
                        />
                      }
                    >
                      <Ellipsis />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-[220px]">
                      <DropdownMenuItem>
                        <Eye />
                        Open
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <Copy />
                        Copy for agent
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive">
                        <Trash2 />
                        Move to Trash
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
          {visible.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={7}
                className="py-6 text-center text-body-sm text-muted-foreground"
              >
                No Items match these filters.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
      <div className="flex min-h-[52px] shrink-0 flex-wrap items-center gap-3 px-3 py-3 @[640px]:py-0">
        <span className="font-mono text-mono-sm text-muted-foreground">
          {selected.length} of {TOTAL} selected
        </span>
        <div className="flex-1" />
        <label
          htmlFor="ds-table-rows"
          className="text-caption text-subtle-foreground"
        >
          Rows
        </label>
        <NativeSelect
          id="ds-table-rows"
          size="sm"
          value={pageSize}
          onChange={(event) => {
            setPageSize(Number(event.target.value));
            setPage(0);
          }}
          className="[&_select]:pl-2 [&_select]:font-mono [&_select]:text-mono-sm"
        >
          <NativeSelectOption value={25}>25</NativeSelectOption>
          <NativeSelectOption value={50}>50</NativeSelectOption>
          <NativeSelectOption value={100}>100</NativeSelectOption>
        </NativeSelect>
        <span
          aria-live="polite"
          className="font-mono text-mono-sm text-muted-foreground"
        >
          {first}–{last} of {TOTAL}
        </span>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => {
              setPage((current) => current - 1);
            }}
            className="rounded-md inset-ring-1 inset-ring-border-raised disabled:opacity-40 disabled:inset-ring-border"
          >
            <ChevronLeft className="size-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next page"
            disabled={page >= pageCount - 1}
            onClick={() => {
              setPage((current) => current + 1);
            }}
            className="rounded-md inset-ring-1 inset-ring-border-raised disabled:opacity-40 disabled:inset-ring-border"
          >
            <ChevronRight className="size-3" />
          </Button>
        </div>
      </div>
    </div>
  );
};

const meta = {
  title: "Components/Table",
  component: Table,
} satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Statistics: Story = { render: () => <StaticTable /> };
export const Items: Story = { render: () => <DataTable /> };
