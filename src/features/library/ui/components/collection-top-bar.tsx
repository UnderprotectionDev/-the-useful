import {
  keepPreviousData,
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
import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { CSSProperties, Ref } from "react";

import { Button } from "@/components/ui/button";
import { CollectionsIcon, HomeIcon, PinnedIcon } from "@/components/ui/icons";
import {
  collectionLineage,
  collectionPath,
  spaceColor,
  useCollectionDropTarget,
} from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import { openItemsBatchSize } from "@/features/items/schemas";
import type { PinnedItem } from "@/features/items/schemas";
import { trashTotal, trashedOptions } from "@/features/trash/public";
import { rpc } from "@/lib/orpc/client";
import { retryUnlessGone } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

import { closePage, rememberPage, usePageHistory } from "./page-history";
import { PageSwitcher } from "./page-switcher";
import type { OpenPage } from "./page-switcher";

type PageInk = CSSProperties & { "--pin-ink": string };

// Unfiled Items and pages outside the Library stay neutral.
const spaceInk = (space?: string): PageInk => ({
  "--pin-ink":
    space === undefined ? "var(--muted-foreground)" : spaceColor(space),
});

const PinFace = ({ name, active }: { name: string; active: boolean }) => (
  <>
    <span
      data-label={name.charAt(0)}
      className="grid size-[18px] shrink-0 place-items-center rounded-xs bg-(--pin-ink) text-caption font-bold text-space-foreground before:content-[attr(data-label)]"
    />
    {active && (
      <span
        data-label={name}
        className="truncate text-[12px] font-semibold before:content-[attr(data-label)]"
      />
    )}
  </>
);

const pinClass = (active: boolean) =>
  cn(
    "flex shrink-0 items-center outline-none focus-visible:focus-ring",
    active
      ? "-mx-[7px] h-8 max-w-48 gap-2 rounded-[9px] bg-(--pin-ink)/18 pr-3 pl-[7px]"
      : "rounded-xs"
  );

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
  const drop = useCollectionDropTarget("pin", entry);
  return (
    <Link
      ref={drop.ref}
      to="/collections/$collectionId"
      params={{ collectionId: entry.id }}
      aria-label={`Open pinned ${collectionPath(collections, entry)}`}
      title={collectionPath(collections, entry)}
      data-drop-target={drop.isDropTarget ? "" : undefined}
      style={spaceInk(collectionLineage(collections, entry)[0]?.name)}
      className={cn(
        pinClass(active || drop.isDropTarget),
        drop.dragging && "outline-1 outline-offset-2 outline-(--pin-ink)/40",
        drop.isDropTarget && "outline-2 outline-(--pin-ink)"
      )}
    >
      <PinFace name={entry.name} active={active || drop.isDropTarget} />
    </Link>
  );
};

// A pinned Item takes its first Membership's Space ink; Inbox Items stay neutral.
const PinnedItemLink = ({
  entry,
  active,
}: {
  entry: PinnedItem;
  active: boolean;
}) => (
  <Link
    to="/items/$itemId"
    params={{ itemId: entry.id }}
    aria-label={`Open pinned ${entry.title}`}
    title={entry.path === null ? entry.title : `${entry.path} / ${entry.title}`}
    style={spaceInk(entry.path?.split(" / ")[0])}
    className={pinClass(active)}
  >
    <PinFace name={entry.title} active={active} />
  </Link>
);

interface ContextPage {
  title: string;
  count?: number;
  // A plain area name for pages outside the Library, such as "Account".
  section?: string;
}

const ContextTab = ({ title, count, section }: ContextPage) => (
  <div className="flex h-[46px] w-36 min-w-0 items-center gap-2 rounded-md bg-background pr-1 pl-3.5 sm:w-62 sm:shrink-0">
    <div className="min-w-0 flex-1">
      <span className="block truncate font-sans text-label font-medium">
        {title}
      </span>
      {count !== undefined && (
        <span className="block font-sans text-caption text-subtle-foreground">
          {count} {count === 1 ? "Item" : "Items"}
        </span>
      )}
      {section !== undefined && (
        <span className="block truncate text-caption tracking-normal text-subtle-foreground">
          {section}
        </span>
      )}
    </div>
    <Link
      to="/"
      aria-label={`Close ${title} page`}
      className="grid size-6 shrink-0 place-items-center rounded-sm text-subtle-foreground hover:bg-highlight focus-visible:focus-ring"
    >
      <X aria-hidden="true" className="size-3 stroke-[2.1]" />
    </Link>
  </div>
);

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
      className="flex h-[46px] w-36 min-w-10 items-center gap-1 rounded-md bg-background px-1.5 sm:w-62 sm:gap-2 sm:pr-2.5 sm:pl-3.5"
      style={tabInk}
    >
      <div className="min-w-0 flex-1">
        <span className="block truncate font-sans text-label font-medium">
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
        <X aria-hidden="true" className="size-3 stroke-[2.1]" />
      </Link>
    </div>
  );
};

const accountPages: Record<string, string> = {
  "/agent-access": "Agent connections",
  "/agent-access/guide": "Agent usage guide",
  "/settings": "Settings",
};

// The page shown now when it is not a Collection, an Item or Search.
const useContextPage = (pathname: string): ContextPage | null => {
  const trash = pathname === "/trash" || pathname.startsWith("/trash/");
  const { was } = useSearch({ strict: false });
  const listing = useInfiniteQuery({
    ...trashedOptions({ was }),
    enabled: trash,
  });
  if (trash) {
    const counts = listing.data?.pages[0]?.counts;
    return { title: "Trash", count: counts && trashTotal(counts) };
  }
  const account = accountPages[pathname];
  if (account !== undefined) {
    return { title: account, section: "Account" };
  }
  return null;
};

const collectionPage = (
  collections: CollectionSummary[],
  entry: CollectionSummary
): OpenPage => ({
  id: entry.id,
  title: entry.name,
  path:
    collectionLineage(collections, entry)
      .slice(0, -1)
      .map(({ name }) => name)
      .join(" / ") || null,
  kind: "Collection",
  link: {
    to: "/collections/$collectionId",
    params: { collectionId: entry.id },
  },
});

const itemPage = (entry: PinnedItem): OpenPage => ({
  id: entry.id,
  title: entry.title,
  path: entry.path,
  section: "Inbox",
  kind: entry.itemType,
  link: { to: "/items/$itemId", params: { itemId: entry.id } },
});

const PageTab = ({
  page,
  space,
  onClose,
  ref,
}: {
  page: OpenPage;
  space?: string;
  onClose: () => void;
  ref?: Ref<HTMLDivElement>;
}) => (
  <div
    ref={ref}
    className={cn(
      "group/tab flex h-[46px] items-center rounded-md pr-2.5 pl-3.5 sm:shrink-0",
      // A phone has room for the page shown now; the pages menu lists the rest.
      page.current === true
        ? "w-62 min-w-0 bg-background max-sm:shrink"
        : "w-52 hover:bg-highlight max-sm:hidden"
    )}
    style={spaceInk(space)}
  >
    <Link
      {...page.link}
      activeOptions={{ exact: true, includeSearch: false }}
      title={page.path === null ? page.title : `${page.path} / ${page.title}`}
      className="min-w-0 flex-1 rounded-sm outline-none focus-visible:focus-ring"
    >
      <span
        className={cn(
          "block -translate-y-px truncate font-sans text-label",
          page.current === true
            ? "font-medium"
            : "font-normal text-sidebar-foreground"
        )}
      >
        {page.title}
      </span>
      <span className="block truncate text-caption tracking-normal text-(--pin-ink)">
        <span
          aria-hidden="true"
          className="mr-1.5 inline-block size-[7px] rounded-[2px] bg-(--pin-ink)"
        />
        {page.path?.split(" / ").join(" · ") ?? page.section ?? "Library"}
      </span>
    </Link>
    <Button
      variant="ghost"
      size="icon-xs"
      className={
        page.current === true
          ? "-mr-1.5 text-subtle-foreground"
          : "opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
      }
      aria-label={`Close ${page.title} page`}
      onClick={onClose}
    >
      <X aria-hidden="true" className="stroke-[2.1]" />
    </Button>
  </div>
);

// The Item shown as a page; its detail is already loaded for that page.
const useCurrentItem = (itemId?: string) => {
  const { data } = useQuery(
    rpcQuery.items.detail.queryOptions({
      input: { id: itemId ?? "" },
      retry: retryUnlessGone,
      enabled: itemId !== undefined,
    })
  );
  const entry: PinnedItem | undefined = data && {
    id: data.id,
    title: data.title,
    itemType: data.itemType,
    path: data.memberships[0]?.path ?? null,
  };
  return {
    entry,
    archived: data?.lifecycle === "archived",
  };
};

// The Collections and Items opened in this session, with the page shown now.
const useSessionPages = (
  collections: CollectionSummary[],
  pathname: string,
  collectionId?: string
) => {
  const { itemId } = useParams({ strict: false });
  const currentItemId = pathname.startsWith("/items/") ? itemId : undefined;
  const { open, recent, last } = usePageHistory();
  const byId = new Map(collections.map((entry) => [entry.id, entry]));
  const current =
    collectionId === undefined ? undefined : byId.get(collectionId);
  const activeId = current?.id ?? currentItemId;
  const currentItem = useCurrentItem(currentItemId);
  const itemIds = [...open, ...recent].filter((entryId) => !byId.has(entryId));
  const openItems = useQuery({
    ...rpcQuery.items.listOpen.queryOptions({
      input: { ids: itemIds },
      enabled: itemIds.length > 0,
      placeholderData: keepPreviousData,
    }),
    queryFn: async ({ signal }) => {
      const batches = Array.from(
        { length: Math.ceil(itemIds.length / openItemsBatchSize) },
        async (_, index) => {
          const offset = index * openItemsBatchSize;
          const ids = itemIds.slice(offset, offset + openItemsBatchSize);
          return await rpc.items.listOpen({ ids }, { signal });
        }
      );
      const results = await Promise.all(batches);
      return results.flat();
    },
  });
  const opened = current !== undefined || currentItem.entry !== undefined;
  const activeKind = current === undefined ? "Item" : "Collection";
  useEffect(() => {
    if (activeId !== undefined && opened) {
      rememberPage(activeId, activeKind);
    }
  }, [activeId, activeKind, opened]);
  const itemById = new Map(
    (openItems.data ?? []).map((entry) => [entry.id, entry])
  );
  // No tab until the Item is known: a dead link has none.
  if (currentItem.entry) {
    itemById.set(currentItem.entry.id, currentItem.entry);
  }
  const pagesForIds = (ids: string[]) =>
    ids.flatMap((entryId): OpenPage[] => {
      const isCurrent = entryId === activeId;
      const entry = byId.get(entryId);
      if (entry) {
        return [{ ...collectionPage(collections, entry), current: isCurrent }];
      }
      const openItem = itemById.get(entryId);
      return openItem ? [{ ...itemPage(openItem), current: isCurrent }] : [];
    });
  const openPages = pagesForIds(
    activeId !== undefined && !open.includes(activeId)
      ? [...open, activeId]
      : open
  );
  return {
    activeId,
    last,
    openPages,
    recentPages: pagesForIds(recent),
    archived: currentItem.archived,
  };
};

const usePinnedPages = (
  collections: CollectionSummary[],
  activeId?: string
) => {
  const { data: pins } = useQuery(
    rpcQuery.collections.listPinned.queryOptions()
  );
  const { data: pinnedItems = [] } = useQuery(
    rpcQuery.items.listPinned.queryOptions()
  );
  const pinned = (pins ?? []).flatMap((entryId) => {
    const entry = collections.find(({ id }) => id === entryId);
    return entry ? [entry] : [];
  });
  const pinnedPages: OpenPage[] = [
    ...pinned.map((entry) => ({
      ...collectionPage(collections, entry),
      current: entry.id === activeId,
    })),
    ...pinnedItems.map((entry) => ({
      ...itemPage(entry),
      current: entry.id === activeId,
    })),
  ];
  return { pinned, pinnedItems, pinnedPages };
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
  const search = useMatch({
    from: "/_owner/search",
    shouldThrow: false,
    select: (match) => match.search,
  });
  const navigate = useNavigate();
  const context = useContextPage(pathname);
  const { activeId, last, openPages, recentPages, archived } = useSessionPages(
    collections,
    pathname,
    id
  );
  const { pinned, pinnedItems, pinnedPages } = usePinnedPages(
    collections,
    activeId
  );
  const pinnedIds = new Set(pinnedPages.map((entry) => entry.id));
  // Pinned pages are always open and keep their place beside Home; the rest
  // are the tabs of this session and the page shown now.
  const tabs = openPages.filter((entry) => !pinnedIds.has(entry.id));
  const activeTabIndex = tabs.findIndex((entry) => entry.current === true);
  const tabStrip = useRef<HTMLElement>(null);
  const activeTab = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (activeTabIndex === -1) {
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
  }, [activeTabIndex]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const close = async (entryId: string) => {
    if (entryId === activeId) {
      const index = openPages.findIndex((entry) => entry.id === entryId);
      const next = openPages[index + 1] ?? openPages[index - 1];
      await navigate({
        ...(next?.link ?? { to: archived ? "/archive" : "/" }),
        replace: true,
      });
    } else {
      menuButton.current?.focus();
    }
    closePage(entryId);
  };
  const allPages: OpenPage[] = tabs.map((entry) => ({
    ...entry,
    onClose:
      entry.current === true
        ? undefined
        : () => {
            closePage(entry.id);
          },
  }));
  if (search !== undefined) {
    allPages.push({
      id: "search",
      title: "Search",
      path: null,
      kind: "Page",
      link: { to: "/search", search: true },
      current: true,
    });
  } else if (context !== null) {
    allPages.push({
      id: "context",
      title: context.title,
      path: null,
      section: context.section,
      kind: "Page",
      link: { to: "." },
      current: true,
    });
  }
  allPages.push(...pinnedPages);
  const switcher = {
    open: allPages,
    pinned: pinnedPages,
    recent: recentPages.filter((entry) => !pinnedIds.has(entry.id)),
    lastUsed: last,
  };
  return (
    <div className="flex h-14 min-w-0 items-center gap-1 pr-1 pl-1.5 font-mono whitespace-nowrap sm:pr-2">
      <Link
        to="/"
        activeOptions={{ exact: true, includeSearch: false }}
        className="grid size-9 shrink-0 place-items-center rounded-[9px] border border-transparent text-subtle-foreground outline-none hover:bg-highlight focus-visible:focus-ring data-[status=active]:border-border data-[status=active]:bg-background"
        aria-label="Library home"
      >
        <HomeIcon aria-hidden="true" className="size-[15px] stroke-[2.1]" />
      </Link>
      {pinned.length + pinnedItems.length > 0 && (
        <>
          <nav
            aria-label="Pinned"
            className={cn(
              "flex max-w-[35%] shrink-0 scrollbar-none items-center gap-4 overflow-x-auto py-1 pr-[11px]",
              search !== undefined && "max-sm:gap-1 max-sm:pr-1.5"
            )}
          >
            <PageSwitcher
              {...switcher}
              initialFilter="pinned"
              align="start"
              trigger={
                <Button
                  variant="ghost"
                  aria-label="Show pinned pages"
                  className="-mr-[7px] h-8 shrink-0 gap-2 px-1.5 text-sidebar-foreground"
                >
                  <PinnedIcon aria-hidden="true" className="size-3" />
                  <ChevronDown
                    aria-hidden="true"
                    className="-mx-px size-[9px] translate-y-px stroke-3 text-muted-foreground"
                  />
                </Button>
              }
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
                active={entry.id === activeId}
              />
            ))}
          </nav>
          <span
            aria-hidden="true"
            className="mr-1 h-[22px] w-px shrink-0 bg-divider"
          />
        </>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-0.5">
        {tabs.length > 0 && (
          <nav
            ref={tabStrip}
            aria-label="Open pages"
            className={cn(
              "flex min-w-0 scrollbar-none items-center gap-0.5 overflow-x-auto",
              activeTabIndex === -1 && "max-sm:hidden"
            )}
          >
            {tabs.map((entry) => (
              <PageTab
                key={entry.id}
                ref={entry.current === true ? activeTab : undefined}
                page={entry}
                space={
                  entry.path?.split(" / ")[0] ??
                  (entry.kind === "Collection" ? entry.title : undefined)
                }
                onClose={() => {
                  void close(entry.id);
                }}
              />
            ))}
          </nav>
        )}
        {search === undefined ? (
          context && <ContextTab {...context} />
        ) : (
          <SearchTab
            collections={collections}
            query={search.query}
            collectionId={search.collectionId}
            returnCollectionId={search.returnCollectionId}
          />
        )}
      </div>
      <PageSwitcher
        {...switcher}
        initialFilter="open"
        align="end"
        trigger={
          <Button
            ref={menuButton}
            variant="outline"
            className="ml-auto h-8 gap-2 rounded-md px-[13px] font-sans text-[12px] font-normal inset-ring-border-raised"
          >
            <CollectionsIcon
              aria-hidden="true"
              className="size-[13px] stroke-[2.1] text-sidebar-foreground"
            />
            <span>
              {allPages.length}{" "}
              <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                open {allPages.length === 1 ? "page" : "pages"}
              </span>
              <span aria-hidden="true" className="text-[9px]">
                {" "}
                ▾
              </span>
            </span>
          </Button>
        }
      />
    </div>
  );
};
