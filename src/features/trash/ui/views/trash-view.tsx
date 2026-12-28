import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

import { LoadMore } from "@/components/layout/load-more";
import { RetryAlert } from "@/components/layout/retry-alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { itemAge } from "@/features/items/public";
import type {
  PreviousLifecycle,
  TrashCounts,
  TrashedItemSummary,
  TrashGroupCounts,
} from "@/features/items/schemas";
import {
  trashedOptions,
  trashGroups,
  trashTotal,
} from "@/features/trash/queries";
import { PendingDeletionCleanup } from "@/features/trash/ui/components/pending-deletion-cleanup";
import {
  RestoreLifecycle,
  RestorePath,
  TrashThumbnail,
} from "@/features/trash/ui/components/trash-item-summary";
import { cn } from "@/lib/utils";

import { TrashedItemView } from "./trashed-item-view";

const emptyCounts: TrashCounts = {
  active: { today: 0, week: 0, earlier: 0 },
  archived: { today: 0, week: 0, earlier: 0 },
};
const day = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const weekdayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});

const groupItems = (
  items: TrashedItemSummary[],
  counts: TrashGroupCounts,
  now: number
) => {
  const today = Math.floor(now / day) * day;
  const weekStart = today - ((new Date(today).getUTCDay() + 6) % 7) * day;
  const groups = [
    {
      label: "Today",
      count: counts.today,
      date: `${weekdayFormat.format(today)} ${dateFormat.format(today)}`,
      items: items.filter(
        ({ movedAt }) => movedAt !== null && Date.parse(movedAt) >= today
      ),
    },
    {
      label: "This week",
      count: counts.week,
      // "7–9 Dec" within one month, "30 Nov – 2 Dec" across two.
      date: dateFormat
        .formatRange(weekStart, Math.max(weekStart, today - day))
        .replace(/(?<=\d)\s–\s/u, "–"),
      items: items.filter(
        ({ movedAt }) =>
          movedAt !== null &&
          Date.parse(movedAt) >= weekStart &&
          Date.parse(movedAt) < today
      ),
    },
    {
      label: "Earlier",
      count: counts.earlier,
      date: `Before ${dateFormat.format(weekStart)}`,
      items: items.filter(
        ({ movedAt }) => movedAt === null || Date.parse(movedAt) < weekStart
      ),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
};

const destinationClass = "sm:w-48 lg:w-[244px]";
const dateClass = "hidden w-20 text-right sm:block lg:w-24";

const RestoreDestination = ({ entry }: { entry: TrashedItemSummary }) => {
  if (entry.previousLifecycle === "archived") {
    return "Hidden from normal discovery.";
  }
  const [membership] = entry.memberships;
  if (!membership) {
    return "Inbox";
  }
  return (
    <>
      <RestorePath path={membership.path} />
      {entry.memberships.length > 1 && (
        <span className="flex h-5 shrink-0 items-center rounded-[4px] bg-secondary px-1.5 font-mono text-[11px] text-muted-foreground">
          +{entry.memberships.length - 1}
        </span>
      )}
    </>
  );
};

const TrashRows = ({
  items,
  counts,
  itemId,
  was,
  now,
}: {
  items: TrashedItemSummary[];
  counts: TrashGroupCounts;
  itemId?: string;
  was?: PreviousLifecycle;
  now: number;
}) => (
  <div className="mt-2">
    <div
      aria-hidden="true"
      className="hidden gap-6 px-3 pt-2 pb-2.5 text-label text-subtle-foreground sm:flex"
    >
      <span className="flex-1">Item</span>
      <span className={cn("hidden sm:block", destinationClass)}>
        After Restore
      </span>
      <span className={cn("whitespace-nowrap", dateClass)}>Moved to Trash</span>
    </div>
    {groupItems(items, counts, now).map(
      ({ label, count, date, items: group }) => (
        <section key={label} aria-label={label} className="mb-3.5">
          <div className="flex h-11.5 items-center gap-2.5 px-3 pt-2 pb-0.5 text-label">
            <h2 className="font-semibold">{label}</h2>
            <span className="font-mono text-[12px]/4 text-subtle-foreground">
              {count}
            </span>
            <span aria-hidden="true" className="h-px flex-1 bg-divider" />
            <span className="font-mono text-[12px] leading-4 text-subtle-foreground">
              {date}
            </span>
          </div>
          <ul className="flex flex-col gap-0.5">
            {group.map((entry) => {
              const selected = itemId === entry.id;
              return (
                <li
                  key={entry.id}
                  className={cn(
                    "relative flex min-h-20 items-center gap-6 rounded-md border border-transparent px-[11px] py-[9px] text-label hover:bg-highlight",
                    selected &&
                      "border-selected-ring bg-selection hover:bg-selection"
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-6">
                    <div className="hidden shrink-0 md:block">
                      <TrashThumbnail entry={entry} className="h-15 w-28" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-[3px]">
                      <Link
                        to="/trash/$itemId"
                        params={{ itemId: entry.id }}
                        search={{ was }}
                        aria-describedby={`${entry.id}-was ${entry.id}-moved`}
                        aria-current={selected ? "page" : undefined}
                        className="line-clamp-2 text-[16px] leading-[22px] font-semibold tracking-[-0.01em] wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:focus-ring"
                      >
                        {entry.title}
                        {entry.movedAt !== null && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute inset-y-0 right-[11px] z-10",
                              dateClass
                            )}
                            title={dateFormat.format(new Date(entry.movedAt))}
                          />
                        )}
                      </Link>
                      <span className="block truncate text-[14px] leading-5 text-muted-foreground">
                        {entry.itemType && (
                          <span className="text-subtle-foreground">
                            {entry.itemType}
                            {(entry.description ?? "") !== "" && " · "}
                          </span>
                        )}
                        {entry.description}
                      </span>
                      <span className="flex items-center gap-3 text-subtle-foreground sm:hidden">
                        <RestoreLifecycle lifecycle={entry.previousLifecycle} />
                        {entry.movedAt !== null && (
                          <time
                            dateTime={entry.movedAt}
                            className="font-mono text-[12px]/4"
                          >
                            {itemAge(entry.movedAt, now)}
                          </time>
                        )}
                      </span>
                    </div>
                  </div>
                  <div
                    id={`${entry.id}-was`}
                    className={cn(
                      "hidden shrink-0 flex-col gap-1.5 sm:flex",
                      destinationClass
                    )}
                  >
                    <RestoreLifecycle lifecycle={entry.previousLifecycle} />
                    <div className="flex items-center gap-2 text-[12px]/4 text-muted-foreground">
                      <RestoreDestination entry={entry} />
                    </div>
                  </div>
                  <span
                    id={`${entry.id}-moved`}
                    className={cn(
                      "shrink-0 font-mono text-[12px]/4 text-subtle-foreground",
                      dateClass
                    )}
                  >
                    {entry.movedAt === null ? (
                      "—"
                    ) : (
                      <time dateTime={entry.movedAt}>
                        {itemAge(entry.movedAt, now)}
                      </time>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )
    )}
  </div>
);

const TrashFilters = ({
  counts,
  was,
}: {
  counts: TrashCounts;
  was?: PreviousLifecycle;
}) => {
  const filters = [
    { label: "All", value: undefined },
    { label: "Was Active", value: "active" as const },
    { label: "Was Archived", value: "archived" as const },
  ];
  return (
    <nav
      aria-label="Previous Lifecycle"
      className="mt-2 flex flex-wrap gap-1 border-b border-divider pb-3"
    >
      {filters.map(({ label, value }) => (
        <Link
          key={label}
          to="/trash"
          search={{ was: value }}
          aria-current={was === value ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "h-7 gap-2 px-2.5 font-normal text-muted-foreground",
            was === value &&
              "bg-selection font-semibold text-foreground hover:bg-selection"
          )}
        >
          {label}
          <span
            className={cn(
              "font-mono text-[12px]/4 font-normal",
              was === value ? "text-muted-foreground" : "text-subtle-foreground"
            )}
          >
            {trashTotal(counts, value)}
          </span>
        </Link>
      ))}
    </nav>
  );
};

const TrashEmptyState = ({ empty }: { empty: boolean }) => (
  <div className="mt-6 grid flex-1 place-items-center border-t border-divider pb-20">
    <Empty className="border-0 p-0">
      <EmptyHeader className="max-w-[440px]">
        <EmptyMedia className="mb-3 text-subtle-foreground">
          <Trash2 aria-hidden="true" className="size-7" />
        </EmptyMedia>
        <EmptyTitle className="text-title">
          {empty ? "Trash is empty" : "No matching Items"}
        </EmptyTitle>
        <EmptyDescription className="text-body text-wrap">
          {empty
            ? "Items you move to Trash stay here until you delete them permanently. Agents can't see Trash."
            : "Choose All to see every Item in Trash."}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  </div>
);

export const TrashView = ({
  itemId,
  was,
}: {
  itemId?: string;
  was?: PreviousLifecycle;
}) => {
  const query = useSuspenseInfiniteQuery(trashedOptions({ was }));
  const { data, dataUpdatedAt, isRefetchError, isFetching } = query;
  const items = data.pages.flatMap((page) => page.items);
  const counts = data.pages[0]?.counts ?? emptyCounts;
  const total = trashTotal(counts);
  const Heading = itemId === undefined ? "h1" : "h2";
  return (
    <div data-page="flush" className="flex h-[calc(100dvh-64px)] min-h-0">
      <ScrollArea
        className={cn(
          "min-w-0 flex-1",
          itemId !== undefined && "hidden lg:block"
        )}
      >
        <section className="flex min-h-[calc(100dvh-64px)] flex-col px-4 pt-7 pb-4 sm:px-8">
          <header className="space-y-1.5">
            <div className="flex items-baseline gap-3">
              <Heading
                tabIndex={itemId === undefined ? -1 : undefined}
                className="text-h2 font-bold tracking-h2"
              >
                Trash
              </Heading>
              {!isRefetchError && (
                <span
                  aria-label={`${total} Items`}
                  className="font-mono text-body text-subtle-foreground"
                >
                  {total}
                </span>
              )}
            </div>
            <p className="text-label text-muted-foreground">
              Items stay here until you delete them permanently.
            </p>
          </header>
          {isRefetchError && (
            <RetryAlert
              message="Unable to refresh Trash."
              pending={isFetching}
              onRetry={() => {
                void query.refetch();
              }}
            />
          )}
          <PendingDeletionCleanup />
          {!isRefetchError && total > 0 && (
            <TrashFilters counts={counts} was={was} />
          )}
          {!isRefetchError &&
            (items.length === 0 ? (
              <TrashEmptyState empty={total === 0} />
            ) : (
              <TrashRows
                items={items}
                counts={trashGroups(counts, was)}
                itemId={itemId}
                was={was}
                now={dataUpdatedAt}
              />
            ))}
          {!isRefetchError && (
            <LoadMore
              shown={items.length}
              total={trashTotal(counts, was)}
              query={query}
            />
          )}
        </section>
      </ScrollArea>
      {itemId !== undefined && (
        <TrashedItemView key={itemId} itemId={itemId} was={was} />
      )}
    </div>
  );
};

export const TrashError = () => {
  const router = useRouter();
  return (
    <RetryAlert
      message="Unable to load Trash."
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
};
