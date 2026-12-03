import { Link } from "@tanstack/react-router";
import { Archive, Inbox, Layers, Trash2 } from "lucide-react";

const tabClass =
  "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[status=active]:bg-accent data-[status=active]:font-semibold data-[status=active]:text-primary";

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
    <Link to="/archive" className={tabClass}>
      <Archive aria-hidden="true" className="size-4" />
      Archive
    </Link>
    <Link to="/trash" className={tabClass}>
      <Trash2 aria-hidden="true" className="size-4" />
      Trash
    </Link>
  </nav>
);
