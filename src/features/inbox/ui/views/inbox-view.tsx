import { noop, useSuspenseQuery } from "@tanstack/react-query";
import {
  getRouteApi,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  BookOpen,
  Bookmark,
  Box,
  ChevronRight,
  CircleAlert,
  FileText,
  Inbox,
  ListChecks,
} from "lucide-react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemDialog, opensInPlace } from "@/features/items/public";
import type { ItemSummary } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const itemIcons = {
  Reference: Bookmark,
  Recipe: ListChecks,
  "Reusable Part": Box,
  Principle: BookOpen,
  Note: FileText,
} satisfies Record<NonNullable<ItemSummary["itemType"]>, typeof FileText>;

const inboxRoute = getRouteApi("/_owner/inbox");

const InboxItemRow = ({
  id,
  title,
  itemType,
  description,
  createdAt,
  onOpen,
}: ItemSummary & { onOpen: (id: string) => void }) => {
  const Icon = itemType === null ? FileText : itemIcons[itemType];
  return (
    <Item
      render={<li />}
      className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 px-4 py-3.5 focus-within:bg-highlight hover:bg-highlight sm:gap-4 sm:px-5"
    >
      <ItemMedia variant="icon" className={itemRowIconClassName}>
        <Icon aria-hidden="true" className="size-4.5" />
      </ItemMedia>
      <ItemContent className="min-w-0 sm:flex-row sm:items-center sm:gap-5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <ItemTitle className="line-clamp-none flex w-auto min-w-0 flex-wrap gap-x-2.5 gap-y-1 text-base">
            <Link
              className={itemRowLinkClassName}
              data-item-card={id}
              params={{ itemId: id }}
              to="/items/$itemId"
              onClick={(event) => {
                if (opensInPlace(event)) {
                  event.preventDefault();
                  onOpen(id);
                }
              }}
            >
              {title}
            </Link>
            {itemType !== null && (
              <span className="text-label text-muted-foreground">
                {itemType}
              </span>
            )}
          </ItemTitle>
          {description !== null && description !== "" && (
            <ItemDescription className="wrap-break-word whitespace-pre-wrap">
              {description}
            </ItemDescription>
          )}
        </div>
        <time
          className="shrink-0 font-mono text-mono-sm whitespace-nowrap text-muted-foreground sm:w-28 sm:text-right"
          dateTime={createdAt}
        >
          {dateFormat.format(new Date(createdAt))}
        </time>
      </ItemContent>
      <ItemActions>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
        />
      </ItemActions>
    </Item>
  );
};

const InboxHeading = ({ count }: { count?: number }) => (
  <PageHeader
    icon={Inbox}
    title="Inbox"
    description="Items saved without a Collection, ready to organize when you are."
    badge={
      count !== undefined && (
        <Badge className="gap-1.5">
          <span className="font-mono text-mono-sm text-subtle-foreground">
            {count}
          </span>
          {count === 1 ? "Item" : "Items"}
        </Badge>
      )
    }
    actions={
      <Link
        to="/"
        className={buttonVariants({ variant: "outline", size: "lg" })}
      >
        <ArrowLeft aria-hidden="true" />
        Back to Library
      </Link>
    }
  />
);

const InboxLoadError = ({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) => (
  <section className="space-y-6">
    <InboxHeading />
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-card p-5">
      <div className="flex min-w-0 items-start gap-3" role="alert">
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-destructive"
        />
        <div className="space-y-1">
          <h2 className="font-semibold">Unable to load Inbox</h2>
          <p className="text-sm text-muted-foreground">
            The list could not be refreshed. Try again to see your Items.
          </p>
        </div>
      </div>
      <Button disabled={retrying} onClick={onRetry} variant="outline">
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  </section>
);

// Inbox Items open in the modal over the list, paging through the Inbox.
const InboxItemDialog = ({
  items,
  open,
}: {
  items: ItemSummary[];
  open: (id: string | undefined, replace?: boolean) => void;
}) => {
  const { item } = inboxRoute.useSearch();
  const index = items.findIndex((entry) => entry.id === item);
  const step = (offset: number) => {
    const target = index === -1 ? undefined : items.at(index + offset);
    return index + offset >= 0 && target
      ? () => {
          open(target.id, true);
        }
      : undefined;
  };
  return (
    <ItemDialog
      itemId={item}
      origin={
        <>
          <span className="text-foreground">Inbox</span> · No Collections
        </>
      }
      pager={
        index === -1
          ? undefined
          : {
              name: "Items in Inbox",
              label: `${index + 1} of ${items.length}`,
              previous: step(-1),
              next: step(1),
            }
      }
      onClose={() => {
        open(undefined);
      }}
    />
  );
};

export const InboxView = () => {
  const navigate = useNavigate();
  const open = (id: string | undefined, replace = false) => {
    navigate({
      to: "/inbox",
      search: { item: id },
      replace,
      resetScroll: false,
    }).catch(noop);
  };
  const {
    data: items,
    isRefetchError,
    isFetching,
    refetch,
  } = useSuspenseQuery(rpcQuery.items.inbox.queryOptions());
  if (isRefetchError) {
    return (
      <InboxLoadError
        retrying={isFetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  return (
    <section className="space-y-6">
      <InboxHeading count={items.length} />
      <InboxItemDialog items={items} open={open} />
      {items.length === 0 ? (
        <Empty className="min-h-64 border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia
              variant="icon"
              className="size-14 text-muted-foreground"
            >
              <Inbox aria-hidden="true" className="size-6" />
            </EmptyMedia>
            <EmptyTitle>Inbox is empty</EmptyTitle>
            <EmptyDescription>
              Items saved without a Collection appear here. Use New Item, paste
              content, or drop a file to get started.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/35 px-4 py-2.5 text-xs font-medium text-muted-foreground sm:px-5">
            <span>Item</span>
            <span className="inline-flex items-center gap-1.5">
              <ArrowDown aria-hidden="true" className="size-3.5" />
              Newest first
            </span>
          </div>
          <ul className="divide-y" aria-label="Inbox Items">
            {items.map((item) => (
              <InboxItemRow key={item.id} {...item} onOpen={open} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

export const InboxLoading = () => (
  <section className="space-y-6">
    <InboxHeading />
    <output className="sr-only">Loading Inbox…</output>
    <div
      aria-hidden="true"
      className="space-y-3 rounded-md border bg-card p-4 sm:p-5"
    >
      <Skeleton className="h-5 w-24 motion-reduce:animate-none" />
      <Skeleton className="h-14 w-full motion-reduce:animate-none" />
      <Skeleton className="h-14 w-full motion-reduce:animate-none" />
      <Skeleton className="h-14 w-full motion-reduce:animate-none" />
    </div>
  </section>
);

export const InboxError = () => {
  const router = useRouter();
  return (
    <InboxLoadError
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
};
