import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { SpacesView } from "@/features/collections/public";
import { CaptureButton } from "@/features/items/public";
import { LibraryItemGrid } from "@/features/library/ui/components/library-item-grid";
import { usePageHistory } from "@/features/library/ui/components/page-history";
import { rpcQuery } from "@/lib/orpc/query";

const number = new Intl.NumberFormat("en");

export const LibraryView = () => {
  const { data: home } = useSuspenseQuery(rpcQuery.library.home.queryOptions());
  const { data: collections } = useSuspenseQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const { collection, open } = usePageHistory();
  const resume =
    collections.find(({ id }) => id === collection) ??
    collections.find(({ id }) => open.includes(id));
  const libraryLabel = useId();
  const inboxLabel = useId();
  const recentLabel = useId();
  const gallery = new Map(home.gallery.map((entry) => [entry.id, entry]));
  return (
    <section
      aria-labelledby={libraryLabel}
      className="space-y-[18px] font-sans"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1
            id={libraryLabel}
            tabIndex={-1}
            className="text-[28px] leading-9 font-bold tracking-h1"
          >
            Library
          </h1>
          <span
            className="text-body text-muted-foreground"
            aria-label={`${number.format(home.itemCount)} active Items`}
          >
            {number.format(home.itemCount)}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {resume && (
            <Button
              variant="outline"
              className="h-[34px] max-w-full"
              nativeButton={false}
              render={
                <Link
                  to="/collections/$collectionId"
                  params={{ collectionId: resume.id }}
                />
              }
            >
              <span className="text-xs text-muted-foreground">Resume</span>
              <span className="truncate font-semibold">{resume.name}</span>
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
          <CaptureButton />
        </div>
      </header>
      <SpacesView counts={home.spaces} />
      <section aria-labelledby={inboxLabel} className="space-y-3 pt-1.5">
        <div className="flex items-center justify-between gap-3">
          <h2
            id={inboxLabel}
            className="text-[12px] leading-4 text-muted-foreground"
          >
            {number.format(home.inboxCount)}{" "}
            {home.inboxCount === 1 ? "Item" : "Items"} in Inbox · not in a
            Collection yet
          </h2>
          <Button
            variant="ghost"
            size="sm"
            className="px-0 text-[12px] leading-4 text-muted-foreground xl:h-4"
            nativeButton={false}
            render={<Link to="/inbox" />}
          >
            Open Inbox <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <LibraryItemGrid
          entries={home.inbox}
          asOf={home.asOf}
          gallery={gallery}
          collections={collections}
          empty="Your Inbox is empty."
        />
      </section>
      <section aria-labelledby={recentLabel} className="space-y-3 pt-1.5">
        <div className="flex items-center justify-between gap-3">
          <h2
            id={recentLabel}
            className="text-[12px] leading-4 text-muted-foreground"
          >
            Recently added to Spaces
          </h2>
          <Button
            variant="ghost"
            size="sm"
            className="px-0 text-[12px] leading-4 text-muted-foreground xl:h-4"
            nativeButton={false}
            render={<Link to="/all-items" aria-label="All Items in Library" />}
          >
            All Items <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <LibraryItemGrid
          entries={home.recent}
          asOf={home.asOf}
          gallery={gallery}
          collections={collections}
          empty="Items filed in a Space appear here."
        />
      </section>
    </section>
  );
};
