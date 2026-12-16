import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Archive,
  Cable,
  Inbox,
  Layers,
  List,
  ListChecks,
  Search,
  Settings,
  Trash2,
  UserRound,
} from "lucide-react";
import { useRef } from "react";
import type { RefObject } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { rpcQuery } from "@/lib/orpc/query";

const tabClass =
  "inline-flex h-8 items-center gap-2 rounded-sm px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-highlight hover:text-foreground focus-visible:focus-ring data-[status=active]:bg-selection data-[status=active]:font-semibold data-[status=active]:text-foreground";

const ReviewLink = ({ count }: { count: number }) => (
  <Link
    to="/unreviewed-agent-items"
    aria-description="Unreviewed agent items"
    className={tabClass}
  >
    <ListChecks aria-hidden="true" className="size-4" />
    Review
    <Badge className="bg-warning text-warning-foreground">{count}</Badge>
  </Link>
);

const AccountMenu = ({
  allReviewed,
  container,
}: {
  allReviewed: boolean;
  container: RefObject<HTMLElement | null>;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={<Button variant="ghost" size="icon-sm" aria-label="Account" />}
    >
      <UserRound aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" portalContainer={container}>
      <DropdownMenuItem render={<Link to="/unreviewed-agent-items" />}>
        <ListChecks aria-hidden="true" />
        Unreviewed agent items
        {allReviewed && (
          <span className="ml-2 text-subtle-foreground">All reviewed</span>
        )}
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link to="/settings" />}>
        <Settings aria-hidden="true" />
        Settings
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

export const LibraryTabs = () => {
  const navigation = useRef<HTMLElement>(null);
  const { data, isError } = useQuery(
    rpcQuery.items.review.count.queryOptions({ refetchOnWindowFocus: "always" })
  );
  const count = isError ? undefined : data;
  return (
    <nav
      ref={navigation}
      aria-label="Library navigation"
      className="flex flex-wrap items-center gap-1"
    >
      <Link to="/" activeOptions={{ exact: true }} className={tabClass}>
        <Layers aria-hidden="true" className="size-4" />
        Library
      </Link>
      <DialogTrigger
        nativeButton={false}
        render={
          <Link
            to="."
            search={(previous) => ({ ...previous, searchModal: {} })}
            resetScroll={false}
            className={tabClass}
          />
        }
      >
        <Search aria-hidden="true" className="size-4" />
        Search
      </DialogTrigger>
      <Link to="/all-items" className={tabClass}>
        <List aria-hidden="true" className="size-4" />
        All Items
      </Link>
      <Link to="/inbox" className={tabClass}>
        <Inbox aria-hidden="true" className="size-4" />
        Inbox
      </Link>
      {count !== undefined && count > 0 && <ReviewLink count={count} />}
      <Link to="/archive" className={tabClass}>
        <Archive aria-hidden="true" className="size-4" />
        Archive
      </Link>
      <Link to="/agent-access" className={tabClass}>
        <Cable aria-hidden="true" className="size-4" />
        Agent connections
      </Link>
      <Link to="/trash" className={tabClass}>
        <Trash2 aria-hidden="true" className="size-4" />
        Trash
      </Link>
      <AccountMenu allReviewed={count === 0} container={navigation} />
    </nav>
  );
};
