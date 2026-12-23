import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Folder, X } from "lucide-react";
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
import { spaceColor } from "@/features/collections/public";
import type { MembershipReference } from "@/features/collections/schemas";
import {
  assetNodes,
  originalText,
} from "@/features/items/content/serialization";
import type {
  BrowseItemSummary,
  GalleryItemPreview,
  ItemDetail,
} from "@/features/items/schemas";
import { GalleryPreview } from "@/features/items/ui/components/gallery-preview";
import {
  ItemPagerFrame,
  ItemPagerStep,
} from "@/features/items/ui/components/item-pager";
import { ItemPin } from "@/features/items/ui/components/item-pin";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

type SpaceInk = CSSProperties & { "--space-ink": string };
const savedDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const pathSeparator = " / ";

// Space name in its ink, then the rest of the path, separated by "›".
const InkedPath = ({ path }: { path: string }) => {
  const [space = "", ...rest] = path.split(pathSeparator);
  return (
    <>
      <span className="space-text">{space}</span>
      {rest.map((segment, index) => (
        // Path segments are positional; equal names can repeat in one path.
        // oxlint-disable-next-line react/no-array-index-key
        <span key={index}> › {segment}</span>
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

// "Reference · culturedcode.com · saved Nov 18" shared by the modal and page.
const itemMeta = (item: Pick<ItemDetail, "sources" | "createdAt">): string =>
  [
    URL.parse(
      item.sources.find((source) => source.url !== null)?.url ?? ""
    )?.hostname.replace(/^www\./u, ""),
    `saved ${savedDate.format(new Date(item.createdAt))}`,
  ]
    .filter(Boolean)
    .join(" · ");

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
          <span className="flex h-[22px] items-center rounded-full border bg-secondary px-2 text-caption text-sidebar-foreground">
            {item.itemType}
          </span>
        )}
        <span className="text-[12px] leading-4 text-subtle-foreground">
          {itemMeta(item)}
        </span>
      </div>
      {item.description !== null && item.description !== "" && (
        <DialogDescription className="text-body-sm leading-5 text-sidebar-foreground">
          {item.description}
        </DialogDescription>
      )}
      <section aria-labelledby="item-modal-collections" className="mt-2.5">
        <h3
          id="item-modal-collections"
          className="mb-3.5 text-caption font-bold tracking-[0.06em] text-subtle-foreground uppercase"
        >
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

// Gallery card values derived from the detail when the list that opened the
// Item has no gallery preview of its own (Search, Inbox).
const detailPreview = (
  item: ItemDetail
): { entry: BrowseItemSummary; preview: GalleryItemPreview } => {
  const image = assetNodes(item.content).find(({ type }) => type === "image");
  return {
    entry: {
      id: item.id,
      title: item.title,
      itemType: item.itemType,
      description: item.description,
      createdAt: item.createdAt,
      validity: item.validity,
      previewAssetId: image?.attrs.assetId ?? null,
    },
    preview: {
      id: item.id,
      excerpt: item.content.doc.content
        .map((node) => originalText(node))
        .join("\n"),
      opening: [],
      code: null,
      filename: null,
      language: null,
      heading: null,
      files: [],
      relatedCount: 0,
      relatedPreviewIds: [],
      url: null,
    },
  };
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
  renderPreview,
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
  // The opening list's own preview; defaults to one derived from the detail.
  renderPreview?: (itemId: string) => ReactNode;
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
      typingTarget(event.target)
    ) {
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      (event.key === "ArrowLeft" ? pager?.previous : pager?.next)?.();
    }
  };
  const customPreview =
    shownId === undefined ? undefined : renderPreview?.(shownId);
  const derived = detail.data ? detailPreview(detail.data) : undefined;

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
          className="flex min-h-15 shrink-0 flex-wrap items-center gap-2.5 border-b border-divider py-3 pr-3.5 pl-5"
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
          {shownId !== undefined && (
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
                Open as page
              </Link>
              <ItemPin id={shownId} />
            </>
          )}
          <DialogClose
            render={<Button variant="ghost" size="icon" aria-label="Close" />}
          >
            <X aria-hidden="true" className="size-3.5" />
          </DialogClose>
        </header>
        <div className="flex min-h-0 grow flex-col gap-7 overflow-y-auto p-6 md:flex-row">
          {(customPreview ?? derived) !== undefined && (
            <div className="flex min-h-64 w-full shrink-0 md:w-reading md:max-w-[62%]">
              {customPreview ??
                (derived && (
                  <GalleryPreview
                    key={derived.entry.id}
                    entry={derived.entry}
                    preview={derived.preview}
                    large
                    className="aspect-auto size-full rounded-lg"
                  />
                ))}
            </div>
          )}
          <div className="flex min-w-0 grow flex-col gap-3.5 pt-1">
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
                <RetryAlert
                  message="Unable to load Item."
                  pending={detail.isFetching}
                  onRetry={() => {
                    void detail.refetch();
                  }}
                />
              </>
            )}
            {detail.data && (
              <ItemDetails item={detail.data} openedFrom={openedFrom} />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
