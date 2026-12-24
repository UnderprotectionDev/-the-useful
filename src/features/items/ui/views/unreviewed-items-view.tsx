import {
  noop,
  onlineManager,
  useQuery,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import type {
  InfiniteData,
  UseSuspenseInfiniteQueryResult,
} from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { Listbox } from "@ui-sdk/react/listbox";
import {
  ArrowUpRight,
  Check,
  Sparkle,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useState } from "react";

import { LoadMore } from "@/components/layout/load-more";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { AgentMark } from "@/features/agent-access/public";
import { useItemUpdate } from "@/features/items/hooks/use-item-update";
import { unreviewedOptions } from "@/features/items/queries";
import { originName, stanceLabels } from "@/features/items/schemas";
import type {
  ItemDetail,
  UnreviewedItem,
  UnreviewedPage,
} from "@/features/items/schemas";
import { DetailContent } from "@/features/items/ui/components/content/detail-content";
import { ItemPath } from "@/features/items/ui/components/detail/item-path";
import { GalleryPreview } from "@/features/items/ui/components/gallery-preview";
import {
  ItemActionsMenu,
  WorkbenchContextMenu,
} from "@/features/items/ui/components/item-actions-menu";
import { itemAge } from "@/features/items/ui/components/item-thumbnail";
import {
  LinkedItemError,
  OrderMenu,
  OriginFilter,
  PropertyRow,
  WorkbenchPane,
  WorkbenchRow,
  savedBy,
  useListEnd,
  useNarrowPreview,
  useSuccessor,
  useWorkbenchRows,
  useWorkbenchView,
} from "@/features/items/ui/components/item-workbench";
import type { WorkbenchRows } from "@/features/items/ui/components/item-workbench";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { MaturityAction } from "@/features/items/ui/components/maturity-control";
import {
  UnreviewedHeading,
  UnreviewedLoadError,
  unreviewedTitle,
} from "@/features/items/ui/components/unreviewed-states";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const reviewRoute = getRouteApi("/_owner/unreviewed-agent-items");

// The Item just marked Reviewed: it left the list, so its row stays as a
// confirmation with a way back to it (Paper 15.1).
interface Receipt {
  id: string;
  title: string;
  path: string | null;
}

const Separator = () => (
  <span aria-hidden="true" className="text-subtle-foreground">
    ·
  </span>
);

// Collection paths for a row's meta line: the first, then "+N".
const locationLabel = (entry: UnreviewedItem) => {
  const [first] = entry.memberships;
  if (!first) {
    return "Inbox";
  }
  const more = entry.memberships.length - 1;
  return more > 0 ? `${first.path} +${more}` : first.path;
};

const UndoReview = ({
  title,
  item,
}: {
  title: string;
  // Known once the reviewed Item is read again.
  item: Pick<ItemDetail, "id" | "revision"> | undefined;
}) => {
  const { pending, update } = useItemUpdate(item ?? { id: "", revision: 0 });
  return (
    <Button
      variant="secondary"
      aria-label={`Undo review of ${title}`}
      disabled={item === undefined || pending}
      className="h-7 px-2.5 font-sans text-[12px] leading-4"
      onClick={() => {
        update(
          { maturity: "raw" },
          {
            onSuccess: () => {
              toast.add({
                title: "Returned to Raw",
                description: "Agent edits stay ended.",
                type: "success",
              });
            },
            onError: (error) => {
              toast.add({
                title: lifecycleErrorMessage(
                  error,
                  "Unable to undo the review. Try again."
                ),
                type: "error",
              });
            },
          }
        );
      }}
    >
      Undo
    </Button>
  );
};

const ReceiptRow = ({
  receipt,
  reviewed,
}: {
  receipt: Receipt;
  reviewed: ItemDetail | undefined;
}) => (
  <output className="flex h-13 shrink-0 items-center gap-3.5 rounded-md border border-dashed border-border px-2">
    <span className="flex w-20 shrink-0 justify-center">
      <span className="grid size-6 place-items-center rounded-full bg-secondary">
        <Check aria-hidden="true" className="size-3.25" />
      </span>
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-sans">
      <span className="truncate text-body-sm font-medium text-muted-foreground">
        {receipt.title}
      </span>
      <span className="truncate text-[12px] leading-4">
        <span className="text-muted-foreground">Reviewed · </span>
        {receipt.path === null ? (
          <span className="text-muted-foreground">Inbox</span>
        ) : (
          <ItemPath path={receipt.path} />
        )}
      </span>
    </span>
    <Link
      to="/items/$itemId"
      params={{ itemId: receipt.id }}
      aria-label={`Open ${receipt.title}`}
      className="inline-flex h-7 shrink-0 items-center rounded-sm bg-secondary px-2.5 font-sans text-[12px] leading-4 font-medium outline-none hover:bg-highlight focus-visible:focus-ring"
    >
      Open
    </Link>
    <UndoReview title={receipt.title} item={reviewed} />
  </output>
);

const hasFiles = (detail: ItemDetail) =>
  (detail.content.doc.content ?? []).some(
    (node) =>
      node.type === "file" || node.type === "image" || node.type === "codeBlock"
  );

const fileNames = (detail: ItemDetail) =>
  (detail.content.doc.content ?? []).flatMap((node) => {
    if (node.type === "file") {
      return [node.attrs.relativePath ?? node.attrs.filename];
    }
    const name = node.type === "codeBlock" ? node.attrs?.filename : null;
    return name === undefined || name === null || name === "" ? [] : [name];
  });

// Stored files read as the Agent's code blocks; other Content shows its card
// preview, as in the Inbox.
const PaneContent = ({
  entry,
  detail,
}: {
  entry: UnreviewedItem;
  detail: ItemDetail | undefined;
}) => {
  if (detail === undefined) {
    return <Skeleton className="h-80 w-full motion-reduce:animate-none" />;
  }
  if (!hasFiles(detail)) {
    return (
      <GalleryPreview
        key={entry.id}
        entry={entry}
        preview={entry.preview}
        large
        className="aspect-auto h-80 rounded-md border border-divider bg-code"
      />
    );
  }
  return (
    <section
      aria-label="Files"
      className="w-full [&_[data-slot=code-block]]:max-w-none"
    >
      <DetailContent
        document={detail.content}
        contribution={detail.agentContributions}
        agentDates={{
          created: detail.createdAt,
          revision: detail.agentRevision,
        }}
        filesOnly
      />
    </section>
  );
};

const PaneProperties = ({
  entry,
  detail,
}: {
  entry: UnreviewedItem;
  detail: ItemDetail | undefined;
}) => {
  const files = detail ? fileNames(detail) : [];
  const agent = originName(entry.origin);
  return (
    <div className="flex flex-col gap-1.5 border-t border-divider pt-4 pb-8">
      <PropertyRow label="Collections">
        {entry.memberships.length === 0 ? (
          <span className="text-muted-foreground">Inbox</span>
        ) : (
          entry.memberships.map(
            ({ collectionId, path, createdByConnectionId }, index) => (
              <span key={collectionId} className="text-muted-foreground">
                <Link
                  to="/collections/$collectionId"
                  params={{ collectionId }}
                  className="rounded-xs outline-none hover:text-foreground hover:underline focus-visible:focus-ring"
                >
                  {path}
                </Link>
                {/* Only this Item's own connection is named (Paper 14.5). */}
                {createdByConnectionId !== undefined &&
                  createdByConnectionId === detail?.createdByConnectionId &&
                  ` · created by ${agent}`}
                {index < entry.memberships.length - 1 && ","}
              </span>
            )
          )
        )}
      </PropertyRow>
      {files.length > 0 && (
        <PropertyRow label="Files">
          <span className="text-muted-foreground">{files.join(", ")}</span>
        </PropertyRow>
      )}
      {detail && detail.relationships.length > 0 && (
        <PropertyRow label="Related to">
          {detail.relationships.map(({ otherItem }, index) => (
            <span key={otherItem.id} className="text-muted-foreground">
              <Link
                to="/items/$itemId"
                params={{ itemId: otherItem.id }}
                className="rounded-xs outline-none hover:text-foreground hover:underline focus-visible:focus-ring"
              >
                {otherItem.title}
              </Link>
              {index < detail.relationships.length - 1 && ","}
            </span>
          ))}
        </PropertyRow>
      )}
      <PropertyRow label="Tags">
        {detail && detail.tags.length > 0 ? (
          detail.tags.map((tag) => (
            <span
              key={tag}
              className="flex h-6 items-center rounded-sm bg-secondary px-2 text-[12px] leading-4"
            >
              {tag}
            </span>
          ))
        ) : (
          <span className="text-muted-foreground">
            {detail ? "None yet" : "Loading…"}
          </span>
        )}
      </PropertyRow>
      <PropertyRow label="Stance">
        <span className="text-muted-foreground">
          {detail ? stanceLabels[detail.stance] : "…"}
        </span>
      </PropertyRow>
    </div>
  );
};

const ReviewPane = ({
  entry,
  next,
  refreshing,
  now,
  narrow,
  onReviewed,
}: {
  entry: UnreviewedItem;
  narrow: ReturnType<typeof useNarrowPreview>;
  next: Pick<UnreviewedItem, "id" | "title"> | null;
  refreshing: boolean;
  now: number;
  onReviewed: () => void;
}) => {
  const { data: detail } = useQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: entry.id } })
  );
  const host = URL.parse(entry.preview.url ?? "")?.hostname.replace(
    /^www\./u,
    ""
  );
  // The first file in Content order; the preview lists files by name.
  const filename =
    (detail ? fileNames(detail).at(0) : undefined) ??
    entry.preview.filename ??
    entry.preview.files.at(0);
  const note = detail?.agentDescription?.trim() ?? "";
  const noteBy = detail?.agentDescriptionOrigin ?? entry.origin;
  return (
    <WorkbenchPane
      title={entry.title}
      backLabel="Back to Review"
      narrow={narrow}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="min-w-0 font-sans text-2xl leading-8 font-semibold tracking-h2 wrap-anywhere">
            {entry.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 font-sans text-body-sm">
            <span className="text-muted-foreground">
              {entry.itemType ?? "No type"}
            </span>
            {filename !== undefined && filename !== null && (
              <>
                <Separator />
                <span className="font-mono text-[12px] leading-4 text-muted-foreground">
                  {filename}
                </span>
              </>
            )}
            {host !== undefined &&
              host !== "" &&
              entry.preview.url !== null && (
                <>
                  <Separator />
                  <a
                    href={entry.preview.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground"
                  >
                    {host}
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </a>
                </>
              )}
            <Separator />
            <span className="text-subtle-foreground">
              {savedBy(entry.origin)}
            </span>
            <Separator />
            <time
              dateTime={entry.createdAt}
              className="font-mono text-[12px] leading-4 text-subtle-foreground"
            >
              {itemAge(entry.createdAt, now)} ago
            </time>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 max-sm:w-full sm:shrink-0">
          <div className="flex flex-wrap items-center justify-end gap-1">
            <Link
              to="/items/$itemId"
              params={{ itemId: entry.id }}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong px-3 font-sans text-label font-medium outline-none hover:bg-highlight focus-visible:focus-ring"
            >
              <SquareArrowOutUpRight aria-hidden="true" className="size-3.5" />
              Open
            </Link>
            <MaturityAction
              item={{ id: entry.id, revision: entry.revision, maturity: "raw" }}
              variant="default"
              refreshing={refreshing}
              icon={<Check aria-hidden="true" className="size-3.5" />}
              className="h-8 gap-1.5 px-3 font-sans font-semibold"
              onChanged={onReviewed}
            />
            <ItemActionsMenu item={entry} />
          </div>
          <p className="flex flex-col items-end text-right font-sans text-[12px] leading-4">
            <span className="text-muted-foreground">
              Marking as reviewed permanently ends agent edits on this Item.
            </span>
            {next && (
              <span className="text-subtle-foreground">
                Then opens {next.title}.
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-9">
        <PaneContent entry={entry} detail={detail} />
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-start gap-10">
            <div className="flex min-w-60 flex-1 flex-col gap-2.5">
              <h3 className="text-caption font-medium tracking-caption text-subtle-foreground">
                Description
              </h3>
              <p className="font-sans text-body leading-6">
                {entry.description ?? "No description yet."}
              </p>
            </div>
            {note !== "" && (
              <aside className="flex w-85 max-w-full shrink-0 flex-col gap-2.5 rounded-md bg-card px-4 pt-3.5 pb-4">
                <h3 className="flex items-center gap-2 text-[12px] leading-4 font-medium text-muted-foreground">
                  <span className="grid size-5 shrink-0 place-items-center">
                    <AgentMark name={originName(noteBy)} className="size-4.5" />
                  </span>
                  {originName(noteBy)} says
                </h3>
                <p className="line-clamp-6 text-sm leading-[21px] whitespace-pre-wrap">
                  {note}
                </p>
              </aside>
            )}
          </div>
          <PaneProperties entry={entry} detail={detail} />
        </div>
      </div>
    </WorkbenchPane>
  );
};

// Marking waits for the current rows, and for the Item to open next when no
// loaded page holds it.
const isListRefreshing = (
  {
    isFetching,
    isFetchingNextPage,
  }: Pick<UseSuspenseInfiniteQueryResult, "isFetching" | "isFetchingNextPage">,
  nextPending: boolean
) => nextPending || (isFetching && !isFetchingNextPage);

const loadedNeighbour = (
  items: UnreviewedItem[],
  selected: UnreviewedItem | null
) => {
  const position = selected ? items.indexOf(selected) : -1;
  return items[position + 1] ?? items[position - 1] ?? null;
};

// The Item in the preview and the one that opens once it is reviewed.
const useReviewSelection = (
  items: UnreviewedItem[],
  selectedId: string | undefined,
  listed: ReturnType<typeof useWorkbenchView>["listed"],
  hasNextPage: boolean
) => {
  const { origin, order } = listed;
  const successor = useSuccessor(items, selectedId, listed);
  const index = items.findIndex((entry) => entry.id === selectedId);
  // The loaded pages miss the linked Item, or the one that follows it.
  const beyondPages =
    selectedId !== undefined &&
    hasNextPage &&
    (index === -1 || index === items.length - 1);
  const linked = useQuery({
    ...rpcQuery.items.review.entry.queryOptions({
      input: {
        id: selectedId ?? "",
        origin,
        order,
      },
    }),
    enabled: beyondPages,
  });
  const outside = beyondPages ? linked.data : undefined;
  // Null data means the Item left the list; without data it is not known yet.
  const waiting = beyondPages && linked.data === undefined;
  const selected =
    items[index] ?? outside?.item ?? (waiting ? null : successor);
  // The Item that opens once this one leaves the list.
  const next =
    outside?.item.id === selected?.id
      ? (outside?.next ?? null)
      : loadedNeighbour(items, selected);
  return {
    selected,
    next,
    // A guess at the next Item could lead back up the list.
    nextPending: waiting,
    failed: waiting && linked.isError ? linked : null,
  };
};

const ReviewWorkbench = ({
  rows: { counts, total, outdated, items, hasNextPage },
  query,
  view,
  setView,
  listed,
  receipt,
  reviewed,
  onReviewed,
}: ReturnType<typeof useWorkbenchView> & {
  rows: WorkbenchRows<UnreviewedItem>;
  query: UseSuspenseInfiniteQueryResult<InfiniteData<UnreviewedPage>>;
  receipt: Receipt | null;
  reviewed: ItemDetail | undefined;
  onReviewed: (receipt: Receipt) => void;
}) => {
  const navigate = useNavigate();
  const { item: selectedId } = reviewRoute.useSearch();
  const { dataUpdatedAt: now } = query;
  const end = useListEnd(items);
  const { selected, next, nextPending, failed } = useReviewSelection(
    items,
    selectedId,
    listed,
    hasNextPage
  );
  const narrow = useNarrowPreview(selectedId, selected?.id);
  const refreshing = isListRefreshing(query, nextPending);
  const select = (id: string | undefined) => {
    navigate({
      to: "/unreviewed-agent-items",
      search: { item: id },
      replace: true,
      resetScroll: false,
    }).catch(noop);
  };
  return (
    <div className="flex min-h-[640px] flex-col border-t border-divider lg:flex-row">
      <div
        className={cn(
          "flex w-full shrink-0 flex-col gap-3 border-divider pt-4 pb-8 lg:w-104 lg:border-r lg:pr-4",
          narrow.open && "max-lg:hidden"
        )}
      >
        <div className="flex flex-col gap-2">
          <OriginFilter
            counts={counts}
            value={view.origin}
            onValueChange={(origin) => {
              setView({ ...view, origin, since: now });
            }}
          />
          <div className="flex items-center pl-2.5">
            <OrderMenu
              value={view.order}
              onValueChange={(order) => {
                setView({ ...view, order, since: now });
              }}
            />
          </div>
        </div>
        <div className="flex flex-col gap-0.5">
          {receipt && <ReceiptRow receipt={receipt} reviewed={reviewed} />}
          {outdated && (
            <output className="py-6 text-body-sm text-muted-foreground">
              Loading Items…
            </output>
          )}
          <WorkbenchContextMenu items={items} onSelect={select}>
            <Listbox
              aria-label={unreviewedTitle}
              value={selected?.id ?? null}
              // The last loaded row is not the end of the list.
              loop={!hasNextPage}
              onHighlight={end.handleHighlight}
              onValueChange={(value: string | null) => {
                if (value !== null) {
                  select(value);
                }
              }}
              className="flex flex-col gap-0.5 outline-none"
            >
              {items.map((entry) => (
                <WorkbenchRow
                  key={entry.id}
                  entry={entry}
                  now={now}
                  descriptionLines={1}
                  onOpen={() => {
                    select(entry.id);
                    narrow.setOpened(true);
                  }}
                  meta={
                    <>
                      {entry.itemType !== null && (
                        <span className="shrink-0">{entry.itemType} · </span>
                      )}
                      <span className="min-w-0 truncate font-mono">
                        {locationLabel(entry)}
                      </span>
                      <span className="shrink-0">
                        {" "}
                        · {originName(entry.origin)}
                      </span>
                    </>
                  }
                />
              ))}
            </Listbox>
          </WorkbenchContextMenu>
          {failed && <LinkedItemError query={failed} />}
          {!outdated && (
            <LoadMore
              shown={items.length}
              total={total}
              reached={end.reached}
              query={query}
            />
          )}
        </div>
      </div>
      {selected && (
        <ReviewPane
          key={selected.id}
          entry={selected}
          next={next}
          refreshing={refreshing}
          now={now}
          narrow={narrow}
          onReviewed={() => {
            onReviewed({
              id: selected.id,
              title: selected.title,
              path: selected.memberships.at(0)?.path ?? null,
            });
            select(next?.id);
          }}
        />
      )}
    </div>
  );
};

const UnreviewedEmpty = () => (
  <div className="flex min-h-[686px] flex-1 flex-col items-center justify-center gap-5 border-t border-divider pb-29 text-center font-sans">
    <Sparkle
      aria-hidden="true"
      strokeWidth={1.5}
      className="size-8 text-subtle-foreground"
    />
    <div className="flex flex-col gap-2">
      <h2 className="text-title font-semibold">All reviewed</h2>
      <p className="w-110 max-w-full text-body text-muted-foreground">
        Raw Items your agents add to the Inbox or any Collection appear here
        until you review them.
      </p>
    </div>
  </div>
);

export const UnreviewedItemsView = () => {
  const workbench = useWorkbenchView();
  const options = unreviewedOptions(workbench.listed);
  const query = useSuspenseInfiniteQuery({
    ...options,
    refetchOnWindowFocus: () => onlineManager.isOnline() && "always",
  });
  const rows = useWorkbenchRows(workbench, options.queryKey, query);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const reviewed = useQuery({
    ...rpcQuery.items.detail.queryOptions({ input: { id: receipt?.id ?? "" } }),
    enabled: receipt !== null,
  });
  if (query.isRefetchError) {
    return (
      <UnreviewedLoadError
        retrying={query.isFetching}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  // A receipt whose Item is back in the list (returned to Raw) is stale.
  const shownReceipt = reviewed.data?.maturity === "raw" ? null : receipt;
  return (
    <section aria-label={unreviewedTitle} className="flex flex-col">
      <UnreviewedHeading count={rows.counts.total} />
      {rows.counts.total === 0 ? (
        <>
          {shownReceipt && (
            <div className="w-full pb-3 lg:w-104">
              <ReceiptRow receipt={shownReceipt} reviewed={reviewed.data} />
            </div>
          )}
          <UnreviewedEmpty />
        </>
      ) : (
        <ReviewWorkbench
          {...workbench}
          rows={rows}
          query={query}
          receipt={shownReceipt}
          reviewed={reviewed.data}
          onReviewed={setReceipt}
        />
      )}
    </section>
  );
};
