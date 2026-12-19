import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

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
  TrashedItemSummary,
} from "@/features/items/schemas";
import { PendingDeletionCleanup } from "@/features/trash/ui/components/pending-deletion-cleanup";
import {
  RestoreLifecycle,
  RestorePath,
  TrashThumbnail,
} from "@/features/trash/ui/components/trash-item-summary";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

import { TrashedItemView } from "./trashed-item-view";

const day = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const groupItems = (items: TrashedItemSummary[], now: number) => {
  const today = Math.floor(now / day) * day;
  const weekStart = today - ((new Date(today).getUTCDay() + 6) % 7) * day;
  const groups = [
    {
      label: "Today",
      date: dateFormat.format(today),
      items: items.filter(
        ({ movedAt }) => movedAt !== null && Date.parse(movedAt) >= today
      ),
    },
    {
      label: "This week",
      date: dateFormat.formatRange(weekStart, Math.max(weekStart, today - day)),
      items: items.filter(
        ({ movedAt }) =>
          movedAt !== null &&
          Date.parse(movedAt) >= weekStart &&
          Date.parse(movedAt) < today
      ),
    },
    {
      label: "Earlier",
      date: `Before ${dateFormat.format(weekStart)}`,
      items: items.filter(
        ({ movedAt }) => movedAt === null || Date.parse(movedAt) < weekStart
      ),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
};

const destinationClass = "sm:w-48 lg:w-[244px]";
const dateClass = "w-20 text-right lg:w-24";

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
        <span className="shrink-0 rounded-sm bg-card px-1">
          +{entry.memberships.length - 1}
        </span>
      )}
    </>
  );
};

const TrashRows = ({
  items,
  itemId,
  was,
  now,
}: {
  items: TrashedItemSummary[];
  itemId?: string;
  was?: PreviousLifecycle;
  now: number;
}) => (
  <div className="mt-3">
    <div
      aria-hidden="true"
      className="flex gap-6 border-b border-divider px-3 py-4 text-label text-subtle-foreground"
    >
      <span className="flex-1">Item</span>
      <span className={cn("hidden sm:block", destinationClass)}>
        After Restore
      </span>
      <span className="min-w-28 text-right">Moved to Trash</span>
    </div>
    {groupItems(items, now).map(({ label, date, items: group }) => (
      <section key={label} aria-label={label} className="mb-3">
        <div className="flex h-11 items-center gap-2.5 px-3 pt-2 text-label">
          <h2 className="font-semibold">{label}</h2>
          <span className="text-subtle-foreground">{group.length}</span>
          <span className="ml-auto font-mono text-mono-sm text-subtle-foreground">
            {date}
          </span>
        </div>
        <ul>
          {group.map((entry) => {
            const selected = itemId === entry.id;
            return (
              <li key={entry.id}>
                <Link
                  to="/trash/$itemId"
                  params={{ itemId: entry.id }}
                  search={{ was }}
                  aria-label={entry.title}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "flex min-h-20 items-center gap-6 rounded-md border border-transparent p-[11px] text-label outline-none hover:bg-highlight focus-visible:focus-ring",
                    selected &&
                      "border-selected-ring bg-selection hover:bg-selection"
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-6">
                    <TrashThumbnail
                      entry={entry}
                      className="hidden h-14 w-28 md:flex"
                    />
                    <div className="min-w-0 space-y-1">
                      <span className="block font-semibold wrap-anywhere">
                        {entry.title}
                      </span>
                      <span className="block truncate text-muted-foreground">
                        {[entry.itemType, entry.description]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <span className="block text-subtle-foreground sm:hidden">
                        <RestoreLifecycle lifecycle={entry.previousLifecycle} />
                      </span>
                    </div>
                  </div>
                  <div
                    className={cn(
                      "hidden shrink-0 space-y-1 sm:block",
                      destinationClass
                    )}
                  >
                    <RestoreLifecycle lifecycle={entry.previousLifecycle} />
                    <div className="flex items-center gap-2 text-caption text-subtle-foreground">
                      <RestoreDestination entry={entry} />
                    </div>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-mono-sm text-subtle-foreground",
                      dateClass
                    )}
                  >
                    {entry.movedAt === null ? (
                      "—"
                    ) : (
                      <time
                        dateTime={entry.movedAt}
                        title={dateFormat.format(new Date(entry.movedAt))}
                      >
                        {itemAge(entry.movedAt, now)}
                      </time>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    ))}
  </div>
);

export const TrashView = ({
  itemId,
  was,
}: {
  itemId?: string;
  was?: PreviousLifecycle;
}) => {
  const {
    data: items,
    dataUpdatedAt,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.items.trashed.queryOptions());
  const visible =
    was === undefined
      ? items
      : items.filter((item) => item.previousLifecycle === was);
  const active = items.filter(
    (item) => item.previousLifecycle === "active"
  ).length;
  const filters = [
    { label: "All", value: undefined, count: items.length },
    { label: "Was Active", value: "active" as const, count: active },
    {
      label: "Was Archived",
      value: "archived" as const,
      count: items.length - active,
    },
  ];
  const Heading = itemId === undefined ? "h1" : "h2";
  return (
    <div data-page="flush" className="flex h-[calc(100dvh-64px)] min-h-0">
      <ScrollArea
        className={cn(
          "min-w-0 flex-1",
          itemId !== undefined && "hidden lg:block"
        )}
      >
        <section className="flex min-h-[calc(100dvh-64px)] flex-col px-4 pt-8 pb-4 sm:px-8">
          <header className="space-y-1">
            <div className="flex items-baseline gap-3">
              <Heading
                tabIndex={itemId === undefined ? -1 : undefined}
                className="text-h2 font-bold tracking-h2"
              >
                Trash
              </Heading>
              {!isRefetchError && (
                <span
                  aria-label={`${items.length} Items`}
                  className="font-mono text-body text-subtle-foreground"
                >
                  {items.length}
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
                void refetch();
              }}
            />
          )}
          <PendingDeletionCleanup />
          {!isRefetchError && items.length > 0 && (
            <nav
              aria-label="Previous Lifecycle"
              className="mt-1 flex flex-wrap gap-1"
            >
              {filters.map(({ label, value, count }) => (
                <Link
                  key={label}
                  to="/trash"
                  search={{ was: value }}
                  aria-current={was === value ? "page" : undefined}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "h-7 gap-2 px-2.5 font-normal text-muted-foreground",
                    was === value &&
                      "bg-selection text-foreground hover:bg-selection"
                  )}
                >
                  {label}
                  <span className="font-mono text-mono-sm text-subtle-foreground">
                    {count}
                  </span>
                </Link>
              ))}
            </nav>
          )}
          {!isRefetchError && visible.length > 0 && (
            <TrashRows
              items={visible}
              itemId={itemId}
              was={was}
              now={dataUpdatedAt}
            />
          )}
          {!isRefetchError && visible.length === 0 && (
            <div className="mt-6 grid flex-1 place-items-center border-t border-divider pb-20">
              <Empty className="border-0 p-0">
                <EmptyHeader className="max-w-[440px]">
                  <EmptyMedia className="mb-3 text-subtle-foreground">
                    <Trash2 aria-hidden="true" className="size-7" />
                  </EmptyMedia>
                  <EmptyTitle className="text-title">
                    {items.length === 0
                      ? "Trash is empty"
                      : "No matching Items"}
                  </EmptyTitle>
                  <EmptyDescription className="text-body text-wrap">
                    {items.length === 0
                      ? "Items you move to Trash stay here until you delete them permanently. Agents can't see Trash."
                      : "Choose All to see every Item in Trash."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          )}
        </section>
      </ScrollArea>
      {itemId !== undefined && (
        <TrashedItemView
          key={itemId}
          itemId={itemId}
          was={was}
          summary={items.find(({ id }) => id === itemId)}
        />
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
