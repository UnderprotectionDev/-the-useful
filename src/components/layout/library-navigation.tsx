import { Link, useMatch } from "@tanstack/react-router";
import { Inbox, Layers } from "lucide-react";

const tabClass =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[status=active]:bg-accent data-[status=active]:font-semibold data-[status=active]:text-primary";

export const useLibraryTabs = () => {
  const onLibrary =
    useMatch({ from: "/_owner/", shouldThrow: false }) !== undefined;
  const onInbox =
    useMatch({ from: "/_owner/inbox", shouldThrow: false }) !== undefined;
  return onLibrary || onInbox;
};

export const LibraryTabs = () => (
  <nav
    aria-label="Library navigation"
    className="flex flex-wrap items-center gap-1"
  >
    <Link to="/" activeOptions={{ exact: true }} className={tabClass}>
      <Layers aria-hidden="true" className="size-4" />
      Library
    </Link>
    <Link to="/inbox" className={tabClass}>
      <Inbox aria-hidden="true" className="size-4" />
      Inbox
    </Link>
  </nav>
);

export const InboxLink = () => (
  <nav aria-label="Library navigation" className="text-sm">
    <Link
      to="/inbox"
      activeProps={{ className: "font-semibold text-primary" }}
      className="underline-offset-4 hover:underline"
    >
      Inbox
    </Link>
  </nav>
);
