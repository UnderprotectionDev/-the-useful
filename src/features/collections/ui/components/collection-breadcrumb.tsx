import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Ellipsis,
  Folder,
  FolderOpen,
  Search,
} from "lucide-react";
import { Fragment, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { paletteHandle } from "@/components/layout/quick-search";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { collectionLineage } from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { useCollectionDropTarget } from "@/features/collections/ui/components/item-drag";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

type SpaceInk = CSSProperties & { "--space-ink": string };

interface Tree {
  collections: CollectionSummary[];
  current: CollectionSummary;
  onPath: Set<string>;
  // Menus render in a portal, outside the breadcrumb that sets the Space ink.
  ink: string;
}

const menuSurface = "rounded-[14px] p-1.5";
const rowClass =
  "h-[34px] min-h-0 gap-2.5 rounded-md px-2.5 text-label text-sidebar-foreground";
const countClass = "text-caption text-subtle-foreground tabular-nums";
// Quiet until the segment is hovered or focused; stays visible while open.
const chevronClass =
  "grid size-4 shrink-0 place-items-center rounded-xs text-subtle-foreground opacity-0 outline-none group-focus-within/crumb:opacity-100 group-hover/crumb:opacity-100 hover:text-foreground focus-visible:focus-ring data-popup-open:opacity-100 pointer-coarse:opacity-100";
const crumbClass =
  "group/crumb -mx-1.5 min-w-0 gap-0.5 rounded-sm border border-transparent pr-0.5 pl-1.5 has-data-popup-open:border-(--space-ink)/40 has-data-popup-open:bg-(--space-ink)/18 has-data-popup-open:text-foreground";

const pathLabel = (
  collections: CollectionSummary[],
  entry: CollectionSummary
) =>
  collectionLineage(collections, entry)
    .map(({ name }) => name)
    .join(" › ");

const useChildCounts = (parentId: string) => {
  const { data } = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: parentId, page: 0 },
    })
  );
  return new Map(
    data?.overview.children.map(({ id, itemCount }) => [id, itemCount])
  );
};

const SiblingPanel = ({
  tree,
  parent,
  focus,
}: {
  tree: Tree;
  parent: CollectionSummary;
  focus: CollectionSummary;
}) => {
  const counts = useChildCounts(parent.id);
  const entries = tree.collections.filter(
    (entry) => entry.parentId === parent.id
  );
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel className="flex h-7 items-center px-2.5 py-0 tracking-[0.06em] uppercase">
          In {parent.name}
        </DropdownMenuLabel>
        {entries.map((entry) => (
          <SiblingRow
            key={entry.id}
            tree={tree}
            entry={entry}
            count={counts.get(entry.id)}
          />
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator className="mx-1.5 my-[5px]" />
      <DropdownMenuItem
        className={cn(rowClass, "h-8")}
        render={
          <Link
            to="/collections/$collectionId"
            params={{ collectionId: focus.id }}
          />
        }
      >
        <ArrowUpRight aria-hidden="true" className="text-muted-foreground" />
        <span className="max-w-[60%] shrink-0 truncate">Open {focus.name}</span>
        <span className="min-w-0 flex-1 truncate text-right text-caption text-subtle-foreground">
          {pathLabel(tree.collections, focus)}
        </span>
      </DropdownMenuItem>
    </>
  );
};

const SiblingRow = ({
  tree,
  entry,
  count,
}: {
  tree: Tree;
  entry: CollectionSummary;
  count: number | undefined;
}) => {
  const ink: SpaceInk = { "--space-ink": tree.ink };
  const here = entry.id === tree.current.id;
  const onPath = !here && tree.onPath.has(entry.id);
  const hasChildren = tree.collections.some(
    (candidate) => candidate.parentId === entry.id
  );
  const content = (
    <>
      {here && <Check aria-hidden="true" className="text-space-foreground" />}
      {onPath && (
        <FolderOpen aria-hidden="true" className="text-(--space-ink)" />
      )}
      {!here && !onPath && (
        <Folder aria-hidden="true" className="text-subtle-foreground" />
      )}
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          (here || onPath) && "font-semibold text-foreground",
          here && "text-space-foreground"
        )}
      >
        {entry.name}
      </span>
      {here && <span className="text-caption text-space-foreground">here</span>}
      {count !== undefined && (
        <span className={cn(countClass, here && "text-space-foreground")}>
          {count}
        </span>
      )}
    </>
  );
  if (hasChildren && !here) {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger
          className={cn(
            rowClass,
            "[&>svg:last-child]:size-3 [&>svg:last-child]:text-subtle-foreground",
            onPath && "bg-selection"
          )}
        >
          {content}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent
          className={cn(menuSurface, "w-[252px]")}
          style={ink}
          alignOffset={-6}
          sideOffset={6}
        >
          <SiblingPanel tree={tree} parent={entry} focus={entry} />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }
  return (
    <DropdownMenuItem
      aria-current={here ? "page" : undefined}
      className={cn(
        rowClass,
        onPath && "bg-selection",
        here &&
          "bg-(--space-ink) focus:bg-(--space-ink) focus:text-space-foreground"
      )}
      render={
        <Link
          to="/collections/$collectionId"
          params={{ collectionId: entry.id }}
        />
      }
    >
      {content}
    </DropdownMenuItem>
  );
};

const SiblingMenu = ({
  tree,
  segment,
}: {
  tree: Tree;
  segment: CollectionSummary;
}) => {
  const parent = tree.collections.find(
    (entry) => entry.id === segment.parentId
  );
  if (!parent) {
    return null;
  }
  const ink: SpaceInk = { "--space-ink": tree.ink };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Collections in ${parent.name}`}
        className={chevronClass}
      >
        <ChevronDown aria-hidden="true" className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={cn(menuSurface, "w-[264px]")}
        style={ink}
        alignOffset={-8}
      >
        <SiblingPanel tree={tree} parent={parent} focus={segment} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const FoldedSegments = ({ entries }: { entries: CollectionSummary[] }) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      aria-label="Show hidden path"
      className="grid h-5 place-items-center rounded-xs px-1 text-subtle-foreground outline-none hover:bg-highlight hover:text-foreground focus-visible:focus-ring data-popup-open:bg-highlight"
    >
      <Ellipsis aria-hidden="true" className="size-3.5" />
    </DropdownMenuTrigger>
    <DropdownMenuContent className={cn(menuSurface, "min-w-48")}>
      {entries.map((entry) => (
        <DropdownMenuItem
          key={entry.id}
          className={rowClass}
          render={
            <Link
              to="/collections/$collectionId"
              params={{ collectionId: entry.id }}
            />
          }
        >
          <Folder aria-hidden="true" className="text-subtle-foreground" />
          <span className="truncate">{entry.name}</span>
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

const resultLimit = 8;

const SpaceSwitcher = ({
  collections,
  space,
}: {
  collections: CollectionSummary[];
  space: CollectionSummary;
}) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const { data: home } = useQuery(
    rpcQuery.library.home.queryOptions({ enabled: open })
  );
  const spaceItems = new Map(home?.spaces.map(({ id, items }) => [id, items]));
  const spaces = collections.filter((entry) => entry.parentId === null);
  const needle = query.trim().toLowerCase();
  const matches =
    needle === ""
      ? []
      : collections
          .filter((entry) => entry.name.toLowerCase().includes(needle))
          .slice(0, resultLimit);
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const go = (id: string) => {
    close();
    void navigate({
      to: "/collections/$collectionId",
      params: { collectionId: id },
    });
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
        }
      }}
    >
      <PopoverTrigger
        ref={trigger}
        aria-label="Switch Space"
        className={chevronClass}
      >
        <ChevronDown aria-hidden="true" className="size-3" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        alignOffset={-8}
        className={cn(
          menuSurface,
          "gap-0 p-0",
          needle === "" ? "w-[256px]" : "w-[400px]"
        )}
      >
        <Command shouldFilter={false} className="bg-transparent">
          <CommandInput
            aria-label="Switch Space or find a Collection"
            placeholder="Switch Space"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList className="max-h-[min(24rem,var(--available-height))]">
            {needle === "" ? (
              <CommandGroup aria-label="Spaces">
                {spaces.map((entry) => {
                  const selected = entry.id === space.id;
                  const count = spaceItems.get(entry.id);
                  const ink: SpaceInk = {
                    "--space-ink": spaceColor(entry.name),
                  };
                  return (
                    <CommandItem
                      key={entry.id}
                      value={entry.id}
                      aria-current={selected ? "page" : undefined}
                      onSelect={() => {
                        go(entry.id);
                      }}
                      className={cn(
                        "h-8 min-h-0 gap-2.5 rounded-md px-2.5 text-sidebar-foreground [&>svg:last-child]:hidden",
                        selected && "bg-selection font-semibold text-foreground"
                      )}
                      style={ink}
                    >
                      <span
                        aria-hidden="true"
                        className="size-3 shrink-0 rounded-[3px] bg-(--space-ink)"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {entry.name}
                      </span>
                      {count !== undefined && (
                        <span className={countClass}>{count}</span>
                      )}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : (
              <>
                {matches.length > 0 && (
                  <CommandGroup heading="Collections in Library">
                    {matches.map((entry) => {
                      const lineage = collectionLineage(collections, entry);
                      const [root, ...parents] = lineage.slice(0, -1);
                      const ink: SpaceInk = {
                        "--space-ink": spaceColor(lineage[0]?.name ?? ""),
                      };
                      return (
                        <CommandItem
                          key={entry.id}
                          value={entry.id}
                          onSelect={() => {
                            go(entry.id);
                          }}
                          className="h-11 gap-2.5 rounded-md px-2.5 text-sidebar-foreground [&>svg:last-child]:hidden"
                          style={ink}
                        >
                          <span
                            aria-hidden="true"
                            className="grid size-[26px] shrink-0 place-items-center rounded-[7px] bg-(--space-ink)/18"
                          >
                            <Folder className="size-3.5 text-(--space-ink)" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{entry.name}</span>
                            {root && (
                              <span className="block truncate text-caption text-subtle-foreground">
                                in{" "}
                                <span className="space-text">{root.name}</span>
                                {parents.map(({ id, name }) => (
                                  <Fragment key={id}> / {name}</Fragment>
                                ))}
                              </span>
                            )}
                          </span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                )}
                {matches.length > 0 && (
                  <CommandSeparator className="mx-1.5 my-[5px]" />
                )}
                <CommandGroup>
                  <CommandItem
                    value="search-items"
                    onSelect={() => {
                      close();
                      // The Palette returns focus to where it was on opening.
                      trigger.current?.focus();
                      paletteHandle.openWithPayload({ query: query.trim() });
                    }}
                    className="h-8 min-h-0 gap-2.5 rounded-md px-2.5 text-sidebar-foreground [&>svg:last-child]:hidden"
                  >
                    <Search
                      aria-hidden="true"
                      className="size-3 text-subtle-foreground"
                    />
                    <span className="truncate">
                      Search Items for “{query.trim()}”
                    </span>
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

// Each path segment is also a drop target while Items are dragged.
const DropCrumb = ({
  entry,
  children,
}: {
  entry: CollectionSummary;
  children: ReactNode;
}) => {
  const drop = useCollectionDropTarget("crumb", entry);
  return (
    <BreadcrumbItem
      ref={drop.ref}
      data-drop-target={drop.isDropTarget ? "" : undefined}
      className={cn(
        crumbClass,
        drop.dragging && "border-dashed border-(--space-ink)/40",
        drop.isDropTarget &&
          "border-solid border-(--space-ink) bg-(--space-ink)/18 text-foreground"
      )}
    >
      {children}
    </BreadcrumbItem>
  );
};

// Paths deeper than this fold their middle segments into a … menu.
const visibleAncestors = 3;

export const CollectionBreadcrumb = ({
  collections,
  current,
  includeCurrent = false,
}: {
  collections: CollectionSummary[];
  current: CollectionSummary;
  // An Item page ends its path with the Collection it sits in.
  includeCurrent?: boolean;
}) => {
  const lineage = collectionLineage(collections, current);
  const [space, ...rest] = includeCurrent ? lineage : lineage.slice(0, -1);
  if (!space) {
    return null;
  }
  const tree: Tree = {
    collections,
    current,
    onPath: new Set(lineage.map(({ id }) => id)),
    ink: spaceColor(space.name),
  };
  const ink: SpaceInk = { "--space-ink": spaceColor(space.name) };
  const fold = rest.length > visibleAncestors;
  const folded = fold ? rest.slice(0, -2) : [];
  const shown = fold ? rest.slice(-2) : rest;
  const separator = (
    <BreadcrumbSeparator className="text-subtle-foreground/60">
      /
    </BreadcrumbSeparator>
  );
  return (
    <Breadcrumb style={ink}>
      <BreadcrumbList className="gap-2 text-body-sm">
        <DropCrumb entry={space}>
          <BreadcrumbLink
            className="inline-flex min-w-0 items-center gap-2 wrap-anywhere text-(--space-ink)"
            render={
              <Link
                to="/collections/$collectionId"
                params={{ collectionId: space.id }}
              />
            }
          >
            <span
              aria-hidden="true"
              className="inline-block size-2 shrink-0 rounded-[2px] bg-current"
            />
            {space.name}
          </BreadcrumbLink>
          <SpaceSwitcher collections={collections} space={space} />
        </DropCrumb>
        {separator}
        {folded.length > 0 && (
          <>
            <BreadcrumbItem>
              <FoldedSegments entries={folded} />
            </BreadcrumbItem>
            {separator}
          </>
        )}
        {shown.map((entry) => (
          <Fragment key={entry.id}>
            <DropCrumb entry={entry}>
              <BreadcrumbLink
                className="min-w-0 wrap-anywhere"
                render={
                  <Link
                    to="/collections/$collectionId"
                    params={{ collectionId: entry.id }}
                  />
                }
              >
                {entry.name}
              </BreadcrumbLink>
              <SiblingMenu tree={tree} segment={entry} />
            </DropCrumb>
            {separator}
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
