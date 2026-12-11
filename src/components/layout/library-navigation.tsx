import { Link } from "@tanstack/react-router";
import {
  Archive,
  Cable,
  Inbox,
  Layers,
  List,
  Search,
  Trash2,
} from "lucide-react";

import { DialogTrigger } from "@/components/ui/dialog";

const tabClass =
  "inline-flex h-8 items-center gap-2 rounded-sm px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-highlight hover:text-foreground focus-visible:focus-ring data-[status=active]:bg-selection data-[status=active]:font-semibold data-[status=active]:text-foreground";

export const LibraryTabs = () => (
  <nav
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
  </nav>
);
