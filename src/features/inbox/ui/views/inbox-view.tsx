import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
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

const InboxItemRow = ({
  id,
  title,
  itemType,
  description,
  createdAt,
}: ItemSummary) => {
  const Icon = itemType === null ? FileText : itemIcons[itemType];
  return (
    <Item
      render={<li />}
      className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 px-4 py-3.5 focus-within:bg-highlight hover:bg-highlight sm:gap-4 sm:px-5"
    >
      <ItemMedia
        variant="icon"
        className="size-10 rounded-md border bg-muted/40 text-muted-foreground transition-colors group-hover:border-border-raised group-hover:text-foreground"
      >
        <Icon aria-hidden="true" className="size-4.5" />
      </ItemMedia>
      <ItemContent className="min-w-0 sm:flex-row sm:items-center sm:gap-5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <ItemTitle className="line-clamp-none w-auto min-w-0 flex-wrap gap-x-2.5 gap-y-1 text-base">
            <Link
              className="min-w-0 wrap-break-word outline-none group-hover:text-foreground after:absolute after:inset-0 focus-visible:after:inset-1.5 focus-visible:after:rounded-sm focus-visible:after:focus-ring"
              params={{ itemId: id }}
              to="/items/$itemId"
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

export const InboxView = () => {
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
              <InboxItemRow key={item.id} {...item} />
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
