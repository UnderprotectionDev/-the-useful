import {
  useInfiniteQuery,
  useQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  Link,
  useMatch,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { ChevronDown, House, Layers, Pin, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { CSSProperties, RefObject } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  collectionLineage,
  collectionPath,
  spaceColor,
  useCollectionDropTarget,
} from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { PinnedItem } from "@/features/items/schemas";
import { trashTotal, trashedOptions } from "@/features/trash/public";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

import {
  closeCollectionPage,
  rememberCollectionPage,
  useCollectionPageHistory,
} from "./collection-page-history";

const spaceDetails = (
  collections: CollectionSummary[],
  entry: CollectionSummary
) => {
  const lineage = collectionLineage(collections, entry);
  const space = lineage[0] ?? entry;
  const ink: CSSProperties & { "--pin-ink": string } = {
    "--pin-ink": spaceColor(space.name),
  };
  return {
    ink,
    parentPath:
      lineage
        .slice(0, -1)
        .map(({ name }) => name)
        .join(" / ") || "Library",
  };
};

// A pin is also a drop target while Items are dragged.
const PinnedCollection = ({
  entry,
  collections,
  active,
}: {
  entry: CollectionSummary;
  collections: CollectionSummary[];
  active: boolean;
}) => {
  const { ink } = spaceDetails(collections, entry);
  const drop = useCollectionDropTarget("pin", entry);
  return (
    <Link
      ref={drop.ref}
      to="/collections/$collectionId"
      params={{ collectionId: entry.id }}
      aria-label={`Open pinned ${collectionPath(collections, entry)}`}
      title={collectionPath(collections, entry)}
      data-label={
        active || drop.isDropTarget ? entry.name : entry.name.charAt(0)
      }
      data-drop-target={drop.isDropTarget ? "" : undefined}
      style={ink}
      className={cn(
        "grid h-[18px] shrink-0 place-items-center rounded-xs bg-(--pin-ink) text-caption font-bold text-space-foreground outline-none before:content-[attr(data-label)] focus-visible:focus-ring",
        active || drop.isDropTarget ? "px-2" : "w-[18px]",
        drop.dragging && "outline-1 outline-offset-2 outline-(--pin-ink)/40",
        drop.isDropTarget && "outline-2 outline-(--pin-ink)"
      )}
    />
  );
};

// A pinned Item takes its first Membership's Space ink; Inbox Items stay neutral.
const PinnedItemLink = ({
  entry,
  active,
}: {
  entry: PinnedItem;
  active: boolean;
}) => {
  const space = entry.path?.split(" / ")[0];
  const ink: CSSProperties & { "--pin-ink": string } = {
    "--pin-ink":
      space === undefined ? "var(--muted-foreground)" : spaceColor(space),
  };
  return (
    <Link
      to="/items/$itemId"
      params={{ itemId: entry.id }}
      aria-label={`Open pinned ${entry.title}`}
      title={
        entry.path === null ? entry.title : `${entry.path} / ${entry.title}`
      }
      data-label={active ? entry.title : entry.title.charAt(0)}
      style={ink}
      className={cn(
        "grid h-[18px] max-w-40 shrink-0 place-items-center overflow-hidden rounded-xs bg-(--pin-ink) text-caption font-bold whitespace-nowrap text-space-foreground outline-none before:content-[attr(data-label)] focus-visible:focus-ring",
        active ? "px-2" : "w-[18px]"
      )}
    />
  );
};

interface PageGroup {
  label: string;
  pages: CollectionSummary[];
  items?: PinnedItem[];
}

const OpenPages = ({
  groups,
  count,
  collections,
  triggerRef,
  searchOpen,
}: {
  groups: PageGroup[];
  count: number;
  collections: CollectionSummary[];
  triggerRef: RefObject<HTMLButtonElement | null>;
  searchOpen: boolean;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          ref={triggerRef}
          variant="outline"
          className="ml-auto h-[34px] min-w-16 gap-1.5 rounded-[9px] px-2 font-mono text-xs sm:w-[155px]"
        />
      }
    >
      <Layers aria-hidden="true" />
      <span>
        {count}{" "}
        <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
          open pages
        </span>
      </span>
      <ChevronDown aria-hidden="true" className="size-3" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-56">
      {groups.map(({ label, pages, items = [] }) => (
        <DropdownMenuGroup key={label}>
          {pages.length + items.length > 0 && (
            <>
              <DropdownMenuLabel>{label}</DropdownMenuLabel>
              {pages.map((entry) => (
                <DropdownMenuItem
                  key={entry.id}
                  render={
                    <Link
                      to="/collections/$collectionId"
                      params={{ collectionId: entry.id }}
                    />
                  }
                >
                  {collectionPath(collections, entry)}
                </DropdownMenuItem>
              ))}
              {items.map((entry) => (
                <DropdownMenuItem
                  key={entry.id}
                  render={
                    <Link to="/items/$itemId" params={{ itemId: entry.id }} />
                  }
                >
                  {entry.path === null
                    ? entry.title
                    : `${entry.path} / ${entry.title}`}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
            </>
          )}
        </DropdownMenuGroup>
      ))}
      {searchOpen && (
        <DropdownMenuGroup>
          <DropdownMenuLabel>Current page</DropdownMenuLabel>
          <DropdownMenuItem render={<Link to="/search" search={true} />}>
            Search
          </DropdownMenuItem>
        </DropdownMenuGroup>
      )}
      {!searchOpen &&
        groups.every(
          ({ pages, items = [] }) => pages.length + items.length === 0
        ) && <DropdownMenuLabel>No open pages</DropdownMenuLabel>}
    </DropdownMenuContent>
  </DropdownMenu>
);

const ContextTab = ({
  title,
  path,
  count,
  section,
  closeTo = "/",
}: {
  title: string;
  path?: string;
  count?: number;
  // A plain area name for pages outside the Library, such as "Account".
  section?: string;
  closeTo?: "/" | "/archive";
}) => {
  const ink: CSSProperties & { "--pin-ink": string } = {
    "--pin-ink": spaceColor(path?.split(" / ")[0] ?? ""),
  };
  return (
    <div
      className="flex h-[46px] w-36 shrink-0 items-center gap-2 rounded-[10px] bg-background pr-2.5 pl-3.5 sm:w-62"
      style={ink}
    >
      <div className="min-w-0 flex-1">
        <span className="block truncate text-label font-semibold">{title}</span>
        {path !== undefined && (
          <span className="block truncate text-caption text-(--pin-ink)">
            <span
              aria-hidden="true"
              className="mr-1.5 inline-block size-1.5 rounded-[2px] bg-(--pin-ink)"
            />
            {path}
          </span>
        )}
        {count !== undefined && (
          <span className="block text-caption text-subtle-foreground">
            {count} {count === 1 ? "Item" : "Items"}
          </span>
        )}
        {section !== undefined && (
          <span className="block truncate text-caption text-subtle-foreground">
            {section}
          </span>
        )}
      </div>
      <Link
        to={closeTo}
        aria-label={`Close ${title} page`}
        className="grid size-6 shrink-0 place-items-center rounded-sm text-subtle-foreground hover:bg-highlight focus-visible:focus-ring"
      >
        <X aria-hidden="true" className="size-3" />
      </Link>
    </div>
  );
};

const SearchTab = ({
  collections,
  query,
  collectionId,
  returnCollectionId,
}: {
  collections: CollectionSummary[];
  query: string;
  collectionId?: string;
  returnCollectionId?: string;
}) => {
  const scope = collections.find(({ id }) => id === collectionId);
  const tabInk: CSSProperties & { "--search-scope-ink": string } = {
    "--search-scope-ink": spaceColor(
      scope ? (collectionLineage(collections, scope)[0]?.name ?? "") : ""
    ),
  };
  const back = collections.find(({ id }) => id === returnCollectionId);
  return (
    <div
      className="flex h-[46px] w-36 min-w-10 items-center gap-1 rounded-[10px] bg-background px-1.5 sm:w-62 sm:gap-2 sm:pr-2.5 sm:pl-3.5"
      style={tabInk}
    >
      <div className="min-w-0 flex-1">
        <span className="block truncate text-label font-semibold">
          Search{query && ` · ${query}`}
        </span>
        <span
          className={cn(
            "block truncate text-caption",
            scope ? "text-(--search-scope-ink)" : "text-subtle-foreground"
          )}
        >
          {scope && (
            <span
              aria-hidden="true"
              className="mr-1.5 inline-block size-1.5 rounded-[2px] bg-(--search-scope-ink)"
            />
          )}
          {scope ? collectionPath(collections, scope) : "Library"}
        </span>
      </div>
      <Link
        {...(back
          ? ({
              to: "/collections/$collectionId",
              params: { collectionId: back.id },
            } as const)
          : ({ to: "/" } as const))}
        aria-label="Close Search page"
        replace
        className="grid size-6 shrink-0 place-items-center rounded-sm text-subtle-foreground hover:bg-highlight focus-visible:focus-ring"
      >
        <X aria-hidden="true" className="size-3" />
      </Link>
    </div>
  );
};

const ContextPage = ({
  pathname,
  itemId,
}: {
  pathname: string;
  itemId?: string;
}) => {
  const trash = pathname === "/trash" || pathname.startsWith("/trash/");
  const item = pathname.startsWith("/items/") && itemId !== undefined;
  const { was } = useSearch({ strict: false });
  const listing = useInfiniteQuery({
    ...trashedOptions({ was }),
    enabled: trash,
  });
  const detail = useQuery(
    rpcQuery.items.detail.queryOptions({
      input: { id: itemId ?? "" },
      enabled: item,
    })
  );
  if (trash) {
    const counts = listing.data?.pages[0]?.counts;
    return <ContextTab title="Trash" count={counts && trashTotal(counts)} />;
  }
  if (item) {
    const [membership] = detail.data?.memberships ?? [];
    return (
      <ContextTab
        title={detail.data?.title ?? "Item"}
        path={membership?.path}
        closeTo={detail.data?.lifecycle === "archived" ? "/archive" : "/"}
      />
    );
  }
  if (pathname === "/agent-access") {
    return <ContextTab title="Agent connections" section="Account" />;
  }
  if (pathname === "/agent-access/guide") {
    return <ContextTab title="Agent usage guide" section="Account" />;
  }
  return pathname === "/all-items" ? <ContextTab title="All Items" /> : null;
};

export const CollectionTopBar = ({
  id,
  pathname,
}: {
  id?: string;
  pathname: string;
}) => {
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const { data: pins } = useQuery(
    rpcQuery.collections.listPinned.queryOptions()
  );
  const { data: pinnedItems = [] } = useQuery(
    rpcQuery.items.listPinned.queryOptions()
  );
  const search = useMatch({
    from: "/_owner/search",
    shouldThrow: false,
    select: (match) => match.search,
  });
  const { itemId: currentItemId } = useParams({ strict: false });
  const navigate = useNavigate();
  const { open, recent } = useCollectionPageHistory();
  const byId = new Map(collections.map((entry) => [entry.id, entry]));
  const current = id === undefined ? undefined : byId.get(id);
  const activeId = current?.id;
  const tabStrip = useRef<HTMLElement>(null);
  const activeTab = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (activeId !== undefined) {
      rememberCollectionPage(activeId);
    }
  }, [activeId]);
  useEffect(() => {
    if (activeId === undefined || !open.includes(activeId)) {
      return;
    }
    const strip = tabStrip.current;
    const tab = activeTab.current;
    if (strip && tab) {
      const viewport = strip.getBoundingClientRect();
      const bounds = tab.getBoundingClientRect();
      strip.scrollLeft +=
        Math.min(0, bounds.left - viewport.left) ||
        Math.max(0, bounds.right - viewport.right);
    }
  }, [activeId, open]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const pagesForIds = (ids: string[]) =>
    ids.flatMap((entryId) => {
      const entry = byId.get(entryId);
      return entry ? [entry] : [];
    });
  const pinned = pagesForIds(pins ?? []);
  const openPages = pagesForIds(
    activeId !== undefined && !open.includes(activeId)
      ? [...open, activeId]
      : open
  );
  const close = async (entryId: string) => {
    if (entryId === activeId) {
      const index = openPages.findIndex((entry) => entry.id === entryId);
      const next = openPages[index + 1] ?? openPages[index - 1];
      await navigate(
        next
          ? {
              to: "/collections/$collectionId",
              params: { collectionId: next.id },
              replace: true,
            }
          : { to: "/", replace: true }
      );
    } else {
      menuButton.current?.focus();
    }
    closeCollectionPage(entryId);
  };
  return (
    <div className="flex h-14 min-w-0 items-center gap-1 pr-1 pl-1.5 font-mono whitespace-nowrap sm:pr-2">
      <Link
        to="/"
        activeOptions={{ exact: true, includeSearch: false }}
        className="grid size-9 shrink-0 place-items-center rounded-[9px] border border-transparent text-muted-foreground outline-none hover:bg-highlight focus-visible:focus-ring data-[status=active]:border-border data-[status=active]:bg-background"
        aria-label="Library home"
      >
        <House aria-hidden="true" className="size-3.5" />
      </Link>
      {pinned.length + pinnedItems.length > 0 && (
        <nav
          aria-label="Pinned"
          className={cn(
            "flex max-w-[35%] shrink-0 scrollbar-none items-center gap-4 overflow-x-auto border-r border-divider py-1 pr-4 pl-1",
            search !== undefined && "max-sm:gap-1 max-sm:pr-1.5"
          )}
        >
          <Pin
            aria-hidden="true"
            className="size-3 shrink-0 text-muted-foreground"
          />
          {pinned.map((entry) => (
            <PinnedCollection
              key={entry.id}
              entry={entry}
              collections={collections}
              active={entry.id === activeId}
            />
          ))}
          {pinnedItems.map((entry) => (
            <PinnedItemLink
              key={entry.id}
              entry={entry}
              active={entry.id === currentItemId}
            />
          ))}
        </nav>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-0.5">
        {openPages.length > 0 && (
          <nav
            ref={tabStrip}
            aria-label="Open Collection pages"
            className={cn(
              "flex min-w-0 scrollbar-none items-center gap-0.5 overflow-x-auto",
              search !== undefined && "max-sm:max-w-1/5"
            )}
          >
            {openPages.map((entry) => {
              const { ink, parentPath } = spaceDetails(collections, entry);
              const active = entry.id === activeId;
              return (
                <div
                  key={entry.id}
                  ref={active ? activeTab : undefined}
                  className={cn(
                    "group/tab flex h-[46px] w-32 max-w-full shrink-0 items-center rounded-[10px] pr-2.5 pl-3.5 hover:bg-highlight sm:w-52 sm:max-w-none",
                    active &&
                      "bg-[color-mix(in_srgb,var(--pin-ink)_18%,transparent)] hover:bg-[color-mix(in_srgb,var(--pin-ink)_18%,transparent)]"
                  )}
                  style={ink}
                >
                  <Link
                    to="/collections/$collectionId"
                    params={{ collectionId: entry.id }}
                    activeOptions={{ exact: true, includeSearch: false }}
                    title={collectionPath(collections, entry)}
                    className="min-w-0 flex-1 rounded-sm outline-none focus-visible:focus-ring"
                  >
                    <span className="block truncate text-label font-semibold">
                      {entry.name}
                    </span>
                    <span className="block truncate text-caption text-(--pin-ink)">
                      <span
                        aria-hidden="true"
                        className="mr-1.5 inline-block size-1.5 rounded-[2px] bg-(--pin-ink)"
                      />
                      {parentPath}
                    </span>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className={
                      active
                        ? undefined
                        : "opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                    }
                    aria-label={`Close ${entry.name} page`}
                    onClick={() => {
                      void close(entry.id);
                    }}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
          </nav>
        )}
        {search === undefined ? (
          <ContextPage pathname={pathname} itemId={currentItemId} />
        ) : (
          <SearchTab
            collections={collections}
            query={search.query}
            collectionId={search.collectionId}
            returnCollectionId={search.returnCollectionId}
          />
        )}
      </div>
      <OpenPages
        count={openPages.length + Number(search !== undefined)}
        searchOpen={search !== undefined}
        collections={collections}
        triggerRef={menuButton}
        groups={[
          { label: "Pinned", pages: pinned, items: pinnedItems },
          {
            label: "Not pinned",
            pages: openPages.filter(
              (entry) => pins?.includes(entry.id) !== true
            ),
          },
          { label: "Recently closed", pages: pagesForIds(recent) },
        ]}
      />
    </div>
  );
};
