import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Copy, ExternalLink, Folder, X } from "lucide-react";
import { useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { spaceColor } from "@/features/collections/public";
import type { MembershipReference } from "@/features/collections/schemas";
import { quickCopyBlocks } from "@/features/items/content/quick-copy";
import { assetNodes } from "@/features/items/content/serialization";
import { stanceLabels } from "@/features/items/schemas";
import type { BrowseItemSummary, ItemDetail } from "@/features/items/schemas";
import { copyText } from "@/features/items/ui/components/content/detail-actions";
import { relationshipLabel } from "@/features/items/ui/components/detail/relationship-label";
import { GalleryPreview } from "@/features/items/ui/components/gallery-preview";
import { ItemActionsMenu } from "@/features/items/ui/components/item-actions-menu";
import { ItemGone } from "@/features/items/ui/components/item-gone";
import {
  ItemPagerFrame,
  ItemPagerStep,
} from "@/features/items/ui/components/item-pager";
import { ItemPin } from "@/features/items/ui/components/item-pin";
import {
  ItemReading,
  isImageOnly,
} from "@/features/items/ui/components/item-reading";
import { isNotFound, retryUnlessGone } from "@/lib/orpc/errors";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

type SpaceInk = CSSProperties & { "--space-ink": string };
const savedDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const pathSeparator = " / ";

// Space name in its ink, then the rest of the path.
const InkedPath = ({ path }: { path: string }) => {
  const [space = "", ...rest] = path.split(pathSeparator);
  return (
    <>
      <span className="space-text">{space}</span>
      {rest.map((segment, index) => (
        // Path segments are positional; equal names can repeat in one path.
        // oxlint-disable-next-line react/no-array-index-key
        <span key={index}> / {segment}</span>
      ))}
    </>
  );
};

const MembershipRow = ({
  membership,
  openedFrom,
}: {
  membership: MembershipReference;
  openedFrom: boolean;
}) => {
  const [space = ""] = membership.path.split(pathSeparator);
  const style: SpaceInk = { "--space-ink": spaceColor(space) };
  return (
    <li style={style}>
      <Link
        to="/collections/$collectionId"
        params={{ collectionId: membership.collectionId }}
        data-space-row={openedFrom ? "tinted" : ""}
        className={cn(
          "flex h-[38px] items-center gap-2.5 rounded-md px-2.5 text-[12px] leading-4 text-sidebar-foreground outline-none hover:bg-highlight focus-visible:focus-ring",
          openedFrom &&
            "bg-[color-mix(in_srgb,var(--space-ink)_16%,transparent)] text-foreground hover:bg-[color-mix(in_srgb,var(--space-ink)_22%,transparent)]"
        )}
      >
        <span
          aria-hidden="true"
          className="grid size-[22px] shrink-0 place-items-center rounded-sm bg-[color-mix(in_srgb,var(--space-ink)_20%,transparent)] text-(--space-ink)"
        >
          <Folder className="size-3" />
        </span>
        <span className="min-w-0 grow truncate">
          <InkedPath path={membership.path} />
        </span>
        {openedFrom && (
          <span className="shrink-0 text-caption space-text">Opened from</span>
        )}
      </Link>
    </li>
  );
};

const sourceUrl = (item: Pick<ItemDetail, "sources">) =>
  item.sources.find((source) => source.url !== null)?.url ?? undefined;

// "culturedcode.com · saved Nov 18"; the host opens the Source.
const ItemMeta = ({ item }: { item: ItemDetail }) => {
  const url = sourceUrl(item);
  const host = URL.parse(url ?? "")?.hostname.replace(/^www\./u, "") ?? "";
  return (
    <span className="text-[12px] leading-4 text-subtle-foreground">
      {host !== "" && (
        <>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open source, ${host}`}
            className="inline-flex items-center gap-0.5 rounded-xs text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:focus-ring"
          >
            {host}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
          {" · "}
        </>
      )}
      saved {savedDate.format(new Date(item.createdAt))}
    </span>
  );
};

const pillClass =
  "flex h-[22px] items-center rounded-full border px-2 text-caption text-sidebar-foreground";
const headingClass =
  "mb-3.5 text-caption font-bold tracking-[0.06em] text-subtle-foreground uppercase";

// The first of the same copy targets as Quick search.
const QuickCopy = ({ item }: { item: ItemDetail }) => {
  const targets = quickCopyBlocks(
    item.content,
    item.itemType === "Reusable Part"
  );
  return (
    targets.length > 0 && (
      <div className="mt-1 flex flex-wrap gap-2">
        {targets.slice(0, 2).map(({ index, label, text }, position) => (
          <Button
            key={index}
            variant={position === 0 ? "default" : "outline"}
            onClick={() => {
              void copyText(text, "Copied");
            }}
          >
            <Copy aria-hidden="true" />
            Copy {label}
          </Button>
        ))}
      </div>
    )
  );
};

const RelatedList = ({ item }: { item: ItemDetail }) =>
  item.relationships.length > 0 && (
    <section aria-labelledby="item-modal-related" className="mt-2.5">
      <h3 id="item-modal-related" className={headingClass}>
        Related Items
      </h3>
      <ul className="flex flex-col gap-0.5">
        {item.relationships.map((relationship) => (
          <li
            key={`${relationship.sourceItemId}:${relationship.targetItemId}:${relationship.type}`}
          >
            <Link
              to="/items/$itemId"
              params={{ itemId: relationship.otherItem.id }}
              className="-mx-2.5 flex flex-col rounded-md px-2.5 py-2 outline-none hover:bg-highlight focus-visible:focus-ring"
            >
              <span className="text-caption text-subtle-foreground">
                {relationshipLabel(item.id, relationship)}
              </span>
              <span className="truncate text-body-sm font-medium">
                {relationship.otherItem.title}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

const ItemDetails = ({
  item,
  openedFrom,
}: {
  item: ItemDetail;
  openedFrom: string | undefined;
}) => {
  const memberships = [
    ...item.memberships.filter((entry) => entry.collectionId === openedFrom),
    ...item.memberships.filter((entry) => entry.collectionId !== openedFrom),
  ];
  return (
    <>
      <DialogTitle className="text-[24px] leading-[30px] font-bold wrap-anywhere">
        {item.title}
      </DialogTitle>
      <div className="flex flex-wrap items-center gap-2">
        {item.itemType !== null && (
          <span className={cn(pillClass, "bg-secondary")}>{item.itemType}</span>
        )}
        {item.stance !== "unspecified" && (
          <span className={pillClass}>
            <span className="sr-only">Stance: </span>
            {stanceLabels[item.stance]}
          </span>
        )}
        <ItemMeta item={item} />
      </div>
      {item.description !== null && item.description !== "" && (
        <DialogDescription className="text-body-sm leading-5 text-sidebar-foreground">
          {item.description}
        </DialogDescription>
      )}
      <QuickCopy item={item} />
      <section aria-labelledby="item-modal-collections" className="mt-2.5">
        <h3 id="item-modal-collections" className={headingClass}>
          {memberships.length === 0
            ? "No Collections"
            : `In ${memberships.length} ${memberships.length === 1 ? "Collection" : "Collections"}`}
        </h3>
        <ul className="flex flex-col gap-0.5">
          {memberships.map((membership) => (
            <MembershipRow
              key={membership.collectionId}
              membership={membership}
              openedFrom={membership.collectionId === openedFrom}
            />
          ))}
        </ul>
      </section>
      <RelatedList item={item} />
      {item.tags.length > 0 && (
        <ul aria-label="Tags" className="mt-1.5 flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full px-[9px] py-1 text-caption text-sidebar-foreground inset-ring-1 inset-ring-border-raised"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

// An image Item without a preview from the list that opened it.
const imageEntry = (item: ItemDetail): BrowseItemSummary => ({
  id: item.id,
  title: item.title,
  itemType: item.itemType,
  description: item.description,
  createdAt: item.createdAt,
  validity: item.validity,
  previewAssetId:
    assetNodes(item.content).find(({ type }) => type === "image")?.attrs
      .assetId ?? null,
});

// The whole Content, or the large image of an image Item. The list's own
// image shows while the rest loads.
const DialogContentPreview = ({
  item,
  imagePreview,
}: {
  item: ItemDetail | undefined;
  imagePreview: ReactNode;
}): ReactNode => {
  if (item && !isImageOnly(item)) {
    return <ItemReading key={item.id} detail={item} />;
  }
  if (imagePreview !== undefined) {
    return imagePreview;
  }
  return item ? (
    <GalleryPreview
      key={item.id}
      entry={imageEntry(item)}
      large
      className="aspect-auto size-full rounded-lg"
    />
  ) : (
    <Skeleton className="size-full min-h-64 motion-reduce:animate-none" />
  );
};

const typingTarget = (target: EventTarget) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

interface ItemDialogPager {
  // "3 of 12"; the list name labels the pager, such as "Items in Inbox".
  label: string;
  name: string;
  previous?: () => void;
  next?: () => void;
}

// One Item opened over the list it came from (a Collection, Search results or
// Inbox). The caller owns the URL state: `itemId` opens it and `onClose`
// clears it, so back, refresh and links reopen the same Item in place.
export const ItemDialog = ({
  itemId,
  origin,
  ink,
  pager,
  openedFrom,
  pageSearch,
  imagePreview,
  onClose,
}: {
  itemId: string | undefined;
  // Where the Item was opened from, shown in the header.
  origin: ReactNode;
  // Space ink for the header marker; neutral outside a Space.
  ink?: string;
  pager?: ItemDialogPager;
  // The Collection the Item was opened from, listed first as "Opened from".
  openedFrom?: string;
  pageSearch?: { from?: string; fromPage?: number };
  // The image the opening list already shows for this Item.
  imagePreview?: ReactNode;
  onClose: () => void;
}) => {
  // Keep the last Item rendered while the dialog animates closed.
  const [shownId, setShownId] = useState(itemId);
  if (itemId !== undefined && itemId !== shownId) {
    setShownId(itemId);
  }
  const detail = useQuery({
    ...rpcQuery.items.detail.queryOptions({ input: { id: shownId ?? "" } }),
    enabled: shownId !== undefined,
    retry: retryUnlessGone,
  });
  const headerInk: SpaceInk = {
    "--space-ink": ink ?? "var(--subtle-foreground)",
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      typingTarget(event.target) ||
      // An opened image or menu keeps its own arrow keys.
      !(
        event.target instanceof Node &&
        event.currentTarget.contains(event.target)
      )
    ) {
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      (event.key === "ArrowLeft" ? pager?.previous : pager?.next)?.();
    }
  };
  return (
    <Dialog
      open={itemId !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        onKeyDown={onKeyDown}
        finalFocus={() =>
          document.querySelector<HTMLElement>(
            `[data-item-card="${CSS.escape(shownId ?? "")}"]`
          ) ?? true
        }
        className="flex h-[min(760px,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[1120px]"
      >
        <header
          style={headerInk}
          className="flex min-h-15 shrink-0 flex-wrap items-center gap-2.5 border-b border-divider py-3 pr-3.5 pl-5 max-sm:flex-nowrap max-sm:gap-1 max-sm:pr-2 max-sm:pl-4"
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-[2px] bg-(--space-ink)"
          />
          <p className="min-w-0 grow truncate text-label text-subtle-foreground">
            {origin}
          </p>
          {pager && (
            <ItemPagerFrame
              name={pager.name}
              label={pager.label}
              renderStep={(direction) => (
                <ItemPagerStep
                  direction={direction}
                  step={pager[direction]}
                  onSelect={(step) => {
                    step();
                  }}
                />
              )}
            />
          )}
          {shownId !== undefined && !isNotFound(detail.error) && (
            <>
              <Link
                to="/items/$itemId"
                params={{ itemId: shownId }}
                search={pageSearch ?? {}}
                // The page takes the modal's place: back returns to the list.
                replace
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "inset-ring-border-raised"
                )}
              >
                <ExternalLink aria-hidden="true" className="size-3" />
                <span className="max-sm:sr-only">Open as page</span>
              </Link>
              <ItemPin id={shownId} />
              {detail.data && (
                <ItemActionsMenu
                  item={detail.data}
                  opened
                  pageSearch={pageSearch}
                  onTrashed={onClose}
                  onMembershipRemoved={(collectionId) => {
                    if (collectionId === openedFrom) {
                      onClose();
                    }
                  }}
                />
              )}
            </>
          )}
          <DialogClose
            render={<Button variant="ghost" size="icon" aria-label="Close" />}
          >
            <X aria-hidden="true" className="size-3.5" />
          </DialogClose>
        </header>
        <div
          key={shownId}
          className="flex min-h-0 grow flex-col gap-7 overflow-y-auto p-6 md:flex-row md:overflow-hidden md:py-0"
        >
          <div className="flex min-w-0 flex-col gap-3.5 pt-1 md:order-last md:min-h-0 md:grow md:overflow-y-auto md:py-6">
            {detail.isPending && (
              <>
                <DialogTitle className="sr-only">Item</DialogTitle>
                <output className="text-body-sm text-muted-foreground">
                  Loading Item…
                </output>
              </>
            )}
            {detail.isError && (
              <>
                <DialogTitle className="sr-only">Item</DialogTitle>
                {isNotFound(detail.error) && shownId !== undefined ? (
                  <ItemGone key={shownId} itemId={shownId} />
                ) : (
                  <RetryAlert
                    message="Unable to load Item."
                    pending={detail.isFetching}
                    onRetry={() => {
                      void detail.refetch();
                    }}
                  />
                )}
              </>
            )}
            {detail.data && (
              <ItemDetails item={detail.data} openedFrom={openedFrom} />
            )}
          </div>
          {!detail.isError && (
            <div className="flex w-full shrink-0 md:min-h-0 md:w-reading md:max-w-[62%] md:overflow-y-auto md:py-6">
              <DialogContentPreview
                item={detail.data}
                imagePreview={imagePreview}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
