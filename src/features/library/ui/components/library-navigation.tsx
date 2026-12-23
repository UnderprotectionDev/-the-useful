import { noop, onlineManager, useQuery } from "@tanstack/react-query";
import {
  Link,
  useHydrated,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import {
  Cable,
  Inbox,
  List,
  LogOut,
  Plug,
  Settings,
  UserRound,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { paletteHandle, searchFieldId } from "@/components/layout/quick-search";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AllItemsIcon,
  ArchivedIcon,
  CollectionsIcon,
  ReviewIcon,
  SearchGlassIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

import { CollectionTopBar } from "./collection-top-bar";

const tabClass =
  "inline-flex h-8 items-center gap-2 rounded-sm px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-highlight hover:text-foreground focus-visible:focus-ring data-[status=active]:bg-selection data-[status=active]:font-semibold data-[status=active]:text-foreground";

const signOut = async () => {
  try {
    const { error } = await authClient.signOut();
    if (!error) {
      window.location.assign("/login");
      return;
    }
  } catch {
    // Keep the current page open when the auth service cannot be reached.
  }
  toast.add({ title: "Unable to sign out. Try again.", type: "error" });
};

const ReviewLink = ({ count }: { count: number }) => (
  <Link
    to="/unreviewed-agent-items"
    aria-description="Unreviewed agent items"
    className={tabClass}
  >
    <ReviewIcon aria-hidden="true" className="size-4 stroke-[1.95]" />
    Review
    <Badge className="bg-warning text-warning-foreground">{count}</Badge>
  </Link>
);

const initials = (name: string | undefined) =>
  (name ?? "")
    .split(/\s+/u)
    .filter(Boolean)
    .filter((_, index, parts) => index === 0 || index === parts.length - 1)
    .map((part) => part[0]?.toUpperCase())
    .join("");

const AccountMenu = ({
  reviewCount,
  library,
  compact = false,
  container,
}: {
  reviewCount: number | undefined;
  library?: { itemCount: number; spaceCount: number };
  compact?: boolean;
  container: RefObject<HTMLElement | null>;
}) => {
  const hydrated = useHydrated();
  const { data: session } = authClient.useSession();
  const { data: connections } = useQuery(
    rpcQuery.agentAccess.list.queryOptions()
  );
  const owner = initials(session?.user.name);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={
              compact
                ? "size-[30px] rounded-full border-0 bg-card p-0 ring-selected-ring data-popup-open:ring-2"
                : undefined
            }
            aria-label="Account"
            disabled={!hydrated}
          />
        }
      >
        {owner ? (
          // Decorative initials stay out of the accessible name, which is "Account".
          <span
            aria-hidden="true"
            data-initials={owner}
            className="font-mono text-[11px] font-semibold before:content-[attr(data-initials)]"
          />
        ) : (
          <UserRound aria-hidden="true" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side={compact ? "right" : "bottom"}
        positionMethod={compact ? "fixed" : undefined}
        portalContainer={container}
        className="min-w-64"
      >
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar>
            <AvatarFallback>{owner || "?"}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-title font-semibold">Private Library</p>
            {library && (
              <p className="text-xs text-muted-foreground">
                {number.format(library.itemCount)} Items · {library.spaceCount}{" "}
                Spaces
              </p>
            )}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link to="/unreviewed-agent-items" />}>
          <ReviewIcon aria-hidden="true" className="text-warning" />
          Unreviewed agent items
          {reviewCount === 0 ? (
            <span className="ml-auto text-subtle-foreground">All reviewed</span>
          ) : (
            reviewCount !== undefined && (
              <Badge className="ml-auto h-4 min-w-4 rounded-full bg-warning px-1 text-[10px] leading-3 text-warning-foreground">
                {reviewCount}
              </Badge>
            )
          )}
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link to="/agent-access" />}>
          <Plug aria-hidden="true" />
          Agent connections
          {connections !== undefined && connections.length > 0 && (
            <span className="ml-auto flex items-center gap-1.5 text-xs text-success">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-success"
              />
              {connections.length} active
            </span>
          )}
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link to="/archive" />}>
          <ArchivedIcon aria-hidden="true" />
          Archive
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link to="/settings" />}>
          <Settings aria-hidden="true" />
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => {
            void signOut();
          }}
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const number = new Intl.NumberFormat("en-US");

const SidebarInboxLink = ({
  className,
  count,
}: {
  className: string;
  count?: number;
}) => (
  <div className="relative shrink-0">
    <Link
      className={className}
      to="/inbox"
      aria-label="Inbox"
      aria-description={count === undefined ? undefined : `${count} Items`}
      title="Inbox"
    >
      <Inbox aria-hidden="true" className="size-4" />
    </Link>
    {count !== undefined && count > 0 && (
      <Badge
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] right-[3px] h-4 min-w-4 rounded-full border-0 bg-selection px-[3px] text-[9px] leading-3 font-normal text-foreground"
      >
        {count}
      </Badge>
    )}
  </div>
);

const SidebarSearchButton = ({
  className,
  pathname,
}: {
  className: string;
  pathname: string;
}) => {
  const hydrated = useHydrated();
  const icon = <SearchGlassIcon aria-hidden="true" className="size-4" />;
  if (pathname === "/search") {
    return (
      <button
        type="button"
        className={cn(className, "mt-4 bg-selection text-foreground")}
        aria-current="page"
        aria-label="Search"
        title="Search"
        disabled={!hydrated}
        onClick={() => {
          document.querySelector<HTMLElement>(`#${searchFieldId}`)?.focus();
        }}
      >
        {icon}
      </button>
    );
  }
  return (
    <DialogTrigger
      handle={paletteHandle}
      payload={{}}
      className={cn(className, "mt-4")}
      aria-label="Search"
      title="Search"
      disabled={!hydrated}
    >
      {icon}
    </DialogTrigger>
  );
};

const railPages = ["/all-items", "/inbox", "/trash"] as const;

// Loads the code of the rail's pages ahead of a click. Without it, a page
// opened offline can't draw even its own error, and the router reloads the app.
const useRailPages = (enabled: boolean) => {
  const router = useRouter();
  useEffect(() => {
    if (enabled) {
      for (const path of railPages) {
        const page = router.routesByPath[path];
        // A click loads the page again, so a failure here needs no answer.
        Promise.all([
          router.loadRouteChunk(page),
          router.loadRouteChunk(page, "errorComponent"),
        ]).catch(noop);
      }
    }
  }, [router, enabled]);
};

export const LibraryTabs = ({
  captureActions,
  collectionId,
  libraryShell,
}: {
  captureActions: ReactNode;
  collectionId?: string;
  libraryShell: boolean;
}) => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  useRailPages(libraryShell);
  const trash = pathname === "/trash" || pathname.startsWith("/trash/");
  const item = pathname.startsWith("/items/") && pathname !== "/items/new";
  const lifecycleSurface = trash || item || pathname === "/all-items";
  const settings = pathname === "/settings";
  const reviewPage = pathname === "/unreviewed-agent-items";
  const navigation = useRef<HTMLElement>(null);
  const { data, isError } = useQuery(
    rpcQuery.items.review.count.queryOptions({
      refetchOnWindowFocus: () => onlineManager.isOnline() && "always",
    })
  );
  const { data: home } = useQuery(
    rpcQuery.library.home.queryOptions({ enabled: libraryShell })
  );
  const count = isError ? undefined : data;
  const showReview = count !== undefined && count > 0;
  if (libraryShell) {
    const linkClass =
      "relative grid size-10 shrink-0 place-items-center rounded-lg text-sidebar-foreground outline-none hover:bg-highlight focus-visible:focus-ring";
    return (
      <>
        <CollectionTopBar id={collectionId} pathname={pathname} />
        <nav
          ref={navigation}
          aria-label="Library navigation"
          className="fixed inset-y-0 left-0 z-10 flex w-[60px] scrollbar-none flex-col items-center gap-2 overflow-y-auto bg-sidebar py-2.5"
        >
          <img
            src="/logo.svg"
            alt=""
            className="size-9 shrink-0 object-contain"
          />
          <SidebarSearchButton className={linkClass} pathname={pathname} />
          <Link
            className={cn(linkClass, item && "bg-selection text-foreground")}
            to="/"
            activeOptions={{ exact: true, includeSearch: false }}
            aria-label="Library"
            title="Library"
          >
            <CollectionsIcon aria-hidden="true" className="size-[18px]" />
          </Link>
          <Link
            className={cn(
              linkClass,
              "data-[status=active]:bg-selection data-[status=active]:text-foreground"
            )}
            to="/all-items"
            aria-label="All Items"
            title="All Items"
          >
            <AllItemsIcon aria-hidden="true" className="size-4" />
          </Link>
          <SidebarInboxLink className={linkClass} count={home?.inboxCount} />
          {showReview && (
            <Link
              className={cn(
                linkClass,
                "data-[status=active]:bg-selection data-[status=active]:text-foreground"
              )}
              to="/unreviewed-agent-items"
              aria-label={`Review ${count}`}
              aria-description="Unreviewed agent items"
              title="Unreviewed agent Items"
            >
              <ReviewIcon aria-hidden="true" className="size-4 stroke-[1.95]" />
              <Badge className="absolute top-[3px] right-[3px] h-4 min-w-4 rounded-full border-0 bg-warning px-[3px] text-[9px] leading-3 font-normal text-warning-foreground">
                {count}
              </Badge>
            </Link>
          )}
          <div aria-hidden="true" className="h-px w-6 shrink-0 bg-divider" />
          <div
            className={cn(
              "group/capture flex flex-col items-center gap-2",
              // Paper 16.2 and 17.2: an open dialog holds the one pink action.
              "[body:has([data-primary-dialog])_&_[data-new-item]]:bg-transparent [body:has([data-primary-dialog])_&_[data-new-item]]:text-sidebar-foreground [body:has([data-primary-dialog])_&_[data-new-item]]:inset-ring-1 [body:has([data-primary-dialog])_&_[data-new-item]]:inset-ring-border-raised",
              // Paper 15.1 and 16.1: the page's own button is the one pink action.
              (lifecycleSurface || settings || (reviewPage && showReview)) &&
                "[&_[data-new-item]]:bg-transparent [&_[data-new-item]]:text-sidebar-foreground [&_[data-new-item]]:inset-ring-1 [&_[data-new-item]]:inset-ring-border-raised"
            )}
          >
            {captureActions}
          </div>
          <div className="mt-auto flex flex-col items-center gap-2">
            <Link
              className={cn(
                linkClass,
                trash
                  ? "bg-selection text-foreground"
                  : "text-subtle-foreground"
              )}
              to="/trash"
              aria-label="Trash"
              title="Trash"
            >
              <TrashIcon aria-hidden="true" className="size-4" />
            </Link>
            <AccountMenu
              reviewCount={count}
              library={
                home && {
                  itemCount: home.itemCount,
                  spaceCount: home.spaces.length,
                }
              }
              compact
              container={navigation}
            />
          </div>
        </nav>
      </>
    );
  }
  return (
    <>
      <div className="min-w-0">
        <nav
          ref={navigation}
          aria-label="Library navigation"
          className="flex flex-wrap items-center gap-1"
        >
          <Link to="/" activeOptions={{ exact: true }} className={tabClass}>
            <CollectionsIcon aria-hidden="true" className="size-4" />
            Library
          </Link>
          <Link to="/search" className={tabClass}>
            <SearchGlassIcon aria-hidden="true" className="size-4" />
            Search
          </Link>
          <Link to="/all-items" className={tabClass}>
            <List aria-hidden="true" className="size-4" />
            All Items
          </Link>
          <Link to="/inbox" className={tabClass}>
            <Inbox aria-hidden="true" className="size-4" />
            Inbox
          </Link>
          {showReview && <ReviewLink count={count} />}
          <Link to="/archive" className={tabClass}>
            <ArchivedIcon aria-hidden="true" className="size-4" />
            Archive
          </Link>
          <Link to="/agent-access" className={tabClass}>
            <Cable aria-hidden="true" className="size-4" />
            Agent connections
          </Link>
          <Link to="/trash" className={tabClass}>
            <TrashIcon aria-hidden="true" className="size-4" />
            Trash
          </Link>
          <AccountMenu reviewCount={count} container={navigation} />
        </nav>
      </div>
      {captureActions}
    </>
  );
};
