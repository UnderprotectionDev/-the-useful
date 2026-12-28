import { useHotkey } from "@tanstack/react-hotkeys";
import { Link, useHydrated } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Hand,
  Info,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCollectionItemSequence } from "@/features/collections/public";
import {
  assetReferences,
  mapContentAssets,
} from "@/features/items/content/serialization";
import { useItemUpdate } from "@/features/items/hooks/use-item-update";
import type { ItemDetail } from "@/features/items/schemas";
import { DownloadButton } from "@/features/items/ui/components/content/detail-actions";
import { formatBytes } from "@/features/items/ui/components/content/detail-files";
import { ImageRegionMarkers } from "@/features/items/ui/components/content/image-regions";
import {
  RegionComments,
  RegionDraftQuestion,
  RegionDraftBar,
  RegionDraftSelection,
  useRegionCommentDraft,
} from "@/features/items/ui/components/content/region-comments";
import type { ViewedImage } from "@/features/items/ui/components/content/stored-image";
import { cn } from "@/lib/utils";

import {
  HeaderDivider,
  InspectorToggle,
  ItemMoreMenu,
  OpenSource,
  itemCollection,
  sourceUrl,
} from "./item-page-header";
import type { ItemOrigin } from "./item-page-header";
import {
  InspectorFrame,
  InspectorSection,
  ResponsiveInspector,
  useInspectorState,
} from "./item-page-layout";

interface Size {
  width: number;
  height: number;
}

const zoomSteps = [0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const zoomStepsDown = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.3, 0.2, 0.1];

// "‹ 4 of 9 in Pricing ›": the neighbouring Items of the Collection.
const ViewerStepper = ({
  detail,
  origin,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
}) => {
  const collection = itemCollection(detail, origin);
  const sequence = useCollectionItemSequence(
    collection?.collectionId,
    collection?.page ?? 0,
    detail.id
  );
  if (
    collection === undefined ||
    sequence.position === undefined ||
    sequence.total === undefined
  ) {
    return null;
  }
  const name = collection.path?.split(" / ").at(-1);
  const step = (direction: "previous" | "next") => {
    const target = sequence[direction];
    const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
    const label = direction === "previous" ? "Previous Item" : "Next Item";
    return target === undefined ? (
      <Button variant="ghost" size="icon-sm" aria-label={label} disabled>
        <Icon aria-hidden="true" />
      </Button>
    ) : (
      <Link
        to="/items/$itemId"
        params={{ itemId: target.itemId }}
        search={(previous) => ({
          ...previous,
          image: undefined,
          from: collection.collectionId,
          fromPage: target.page === 0 ? undefined : target.page,
        })}
        aria-label={label}
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "text-muted-foreground [&_svg]:size-4"
        )}
      >
        <Icon aria-hidden="true" />
      </Link>
    );
  };
  return (
    <nav
      aria-label="Items in this Collection"
      className="hidden h-9 shrink-0 items-center gap-2 rounded-lg border border-divider bg-sidebar px-1 md:flex"
    >
      {step("previous")}
      <span className="px-1 text-label whitespace-nowrap tabular-nums">
        {sequence.position} of {sequence.total}
        {name !== undefined && (
          <span className="text-muted-foreground"> in {name}</span>
        )}
      </span>
      {step("next")}
    </nav>
  );
};

// The canvas: the original at fit or a chosen zoom, its regions, and the
// draft selection while a comment is open.
const useZoom = (natural: Size | null) => {
  const frame = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState<Size | null>(null);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  useEffect((): (() => void) | undefined => {
    const element = frame.current;
    if (!element) {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        setAvailable({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);
  const fit =
    natural && available
      ? Math.min(
          available.width / natural.width,
          available.height / natural.height,
          1
        )
      : 1;
  const scale = zoom === "fit" ? fit : zoom;
  const step = (direction: 1 | -1) => {
    const next =
      direction === 1
        ? zoomSteps.find((value) => value > scale + 0.001)
        : zoomStepsDown.find((value) => value < scale - 0.001);
    if (next !== undefined) {
      setZoom(next);
    }
  };
  return { frame, fit, scale, zoom, setZoom, step };
};

type ImageVersion = "original" | "preview";

// The original's stored bytes, or the bounded WebP copy the asset route
// derives for thumbnails.
const imageSource = (assetId: string, version: ImageVersion) =>
  `/api/assets/${assetId}?view=${version === "original" ? "inline" : "thumbnail"}`;

const zoomDividerClass = "h-[18px] w-px shrink-0 bg-divider";
const zoomModeClass =
  "rounded-md font-normal text-muted-foreground aria-pressed:bg-selection";

const ZoomToolbar = ({
  zoom,
  pan,
  version,
}: {
  zoom: ReturnType<typeof useZoom>;
  pan: { active: boolean; toggle: () => void };
  version: { value: ImageVersion; change: (value: ImageVersion) => void };
}) => (
  <div
    role="toolbar"
    aria-label="Image view"
    className="absolute bottom-6 left-1/2 z-30 flex h-10 -translate-x-1/2 items-center gap-0.5 rounded-lg border border-border bg-popover px-1 shadow-[0_8px_24px_var(--color-scrim)]"
  >
    <SegmentedControl
      aria-label="Image version"
      value={version.value}
      className="border-0 bg-transparent p-0"
      indicatorClassName="rounded-md border-0"
      onValueChange={(value) => {
        if (value === "original" || value === "preview") {
          version.change(value);
        }
      }}
    >
      <SegmentedControlItem value="original" className="h-8 rounded-md">
        Original
      </SegmentedControlItem>
      <SegmentedControlItem
        value="preview"
        className="h-8 rounded-md font-normal"
      >
        Preview
      </SegmentedControlItem>
    </SegmentedControl>
    <span aria-hidden="true" className={cn(zoomDividerClass, "ml-1")} />
    <Button
      variant="ghost"
      size="default"
      aria-pressed={zoom.zoom === "fit"}
      className={zoomModeClass}
      onClick={() => {
        zoom.setZoom("fit");
      }}
    >
      Fit
    </Button>
    <Button
      variant="ghost"
      size="default"
      aria-pressed={zoom.zoom === 1}
      className={cn(zoomModeClass, "max-sm:hidden")}
      onClick={() => {
        zoom.setZoom(1);
      }}
    >
      100%
    </Button>
    <span aria-hidden="true" className={zoomDividerClass} />
    <Button
      variant="ghost"
      size="icon"
      aria-label="Zoom out"
      onClick={() => {
        zoom.step(-1);
      }}
    >
      <Minus aria-hidden="true" />
    </Button>
    <output
      aria-label="Zoom"
      className="w-14 text-center text-label font-medium tabular-nums max-sm:sr-only"
    >
      {Math.round(zoom.scale * 100)}%
    </output>
    <Button
      variant="ghost"
      size="icon"
      aria-label="Zoom in"
      onClick={() => {
        zoom.step(1);
      }}
    >
      <Plus aria-hidden="true" />
    </Button>
    <span
      aria-hidden="true"
      className={cn(zoomDividerClass, "pointer-coarse:hidden")}
    />
    <Button
      variant="ghost"
      size="icon"
      aria-label="Pan"
      aria-pressed={pan.active}
      // A finger scrolls the image without a tool.
      className="aria-pressed:bg-selection pointer-coarse:hidden"
      onClick={() => {
        pan.toggle();
      }}
    >
      <Hand aria-hidden="true" />
    </Button>
  </div>
);

// The Collection's Items on this browse page, as a strip of thumbnails.
const Filmstrip = ({
  detail,
  origin,
}: {
  detail: ItemDetail;
  origin?: ItemOrigin;
}) => {
  const collection = itemCollection(detail, origin);
  const sequence = useCollectionItemSequence(
    collection?.collectionId,
    collection?.page ?? 0,
    detail.id
  );
  const items = sequence.query.data?.items ?? [];
  if (collection === undefined || items.length < 2) {
    return null;
  }
  return (
    <nav
      aria-label="Collection filmstrip"
      className="mx-4 flex h-[87px] shrink-0 items-start gap-4 border-t border-divider pt-4 sm:mx-16"
    >
      <div className="w-24 shrink-0 pt-1.5">
        <p className="text-label font-medium">
          {collection.path?.split(" / ").at(-1)}
        </p>
        {sequence.position !== undefined && (
          <p className="text-caption text-subtle-foreground tabular-nums">
            {sequence.position} of {sequence.total}
          </p>
        )}
      </div>
      <ul className="flex min-w-0 gap-2 overflow-x-auto">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to="/items/$itemId"
              params={{ itemId: item.id }}
              search={(previous) => ({
                ...previous,
                from: collection.collectionId,
                fromPage: collection.page === 0 ? undefined : collection.page,
              })}
              aria-label={item.title}
              aria-current={item.id === detail.id ? "page" : undefined}
              title={item.title}
              className="flex h-[46px] w-[72px] items-center justify-center overflow-hidden rounded-md border border-divider bg-card text-caption text-subtle-foreground focus-visible:focus-ring aria-[current]:border-selected-ring aria-[current]:ring-1 aria-[current]:ring-selected-ring aria-[current]:ring-inset"
            >
              {item.previewAssetId === null ? (
                <span className="line-clamp-2 text-center text-[9px] leading-[11px]">
                  {item.title}
                </span>
              ) : (
                <img
                  src={`/api/assets/${item.previewAssetId}?view=thumbnail`}
                  alt=""
                  className="size-full object-cover"
                />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};

// The viewer Inspector's Info tab: the stored original and its comments.
// Alt text, edited in place through the owner's Content update.
const AltText = ({
  detail,
  assetId,
  alt,
}: {
  detail: ItemDetail;
  assetId: string;
  alt: string;
}) => {
  const hydrated = useHydrated();
  const update = useItemUpdate(detail);
  const [value, setValue] = useState<string | null>(null);
  const editable = detail.lifecycle !== "trashed";
  const save = () => {
    const next = (value ?? "").trim();
    if (next === alt) {
      setValue(null);
      return;
    }
    const document = {
      ...detail.content,
      doc: {
        ...detail.content.doc,
        content: (detail.content.doc.content ?? []).map((node) =>
          mapContentAssets(node, (asset) =>
            asset.attrs.assetId === assetId
              ? { ...asset, attrs: { ...asset.attrs, alt: next || null } }
              : asset
          )
        ),
      },
    };
    update.update(
      { content: { document, files: [] } },
      {
        onSuccess: () => {
          setValue(null);
        },
      }
    );
  };
  if (!editable && alt === "") {
    return null;
  }
  return (
    <InspectorSection
      label="Alt text"
      aside={
        editable &&
        value === null && (
          <Button
            variant="ghost"
            size="sm"
            disabled={!hydrated}
            aria-label={alt === "" ? "Add alt text" : "Edit alt text"}
            className="-my-1 h-7 px-2 text-muted-foreground"
            onClick={() => {
              setValue(alt);
            }}
          >
            {alt === "" ? "Add" : "Edit"}
          </Button>
        )
      }
    >
      {value === null ? (
        <p
          className={cn(
            "text-label/[19px] wrap-break-word",
            alt === "" && "text-muted-foreground"
          )}
        >
          {alt === "" ? "No alt text yet." : alt}
        </p>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Textarea
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened on request to write the alt text.
            autoFocus
            aria-label="Alt text"
            value={value}
            maxLength={1024}
            className="min-h-20 text-label"
            onChange={(event) => {
              setValue(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                // Escape leaves the editor, not the viewer.
                event.preventDefault();
                event.stopPropagation();
                setValue(null);
              }
            }}
          />
          <p className="text-caption/[15px] text-subtle-foreground">
            Describes the image for screen readers and agents.
            {/* A stored image is technical Content (verification.server). */}
            {detail.validity === "verified" &&
              " Saving a change sets Validity to Needs reverification."}
          </p>
          {update.error !== undefined && (
            <p role="alert" className="text-caption">
              {update.error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setValue(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={update.pending}>
              Save
            </Button>
          </div>
        </form>
      )}
    </InspectorSection>
  );
};

const ImageInfo = ({
  detail,
  image,
  natural,
  zoom,
  version,
}: {
  detail: ItemDetail;
  image: ViewedImage;
  natural: Size | null;
  zoom: ReturnType<typeof useZoom>;
  version: ImageVersion;
}) => {
  const attrs = assetReferences(detail.content).find(
    ({ assetId }) => assetId === image.assetId
  );
  const url = sourceUrl(detail);
  return (
    <>
      <InspectorSection
        label="Showing"
        aside={
          <span className="text-caption text-subtle-foreground">
            {zoom.zoom === "fit" ? "Fit · " : ""}
            {Math.round(zoom.scale * 100)}%
          </span>
        }
      >
        <p className="text-title font-bold">
          {version === "original" ? "Original file" : "Preview"}
        </p>
        <p className="text-label wrap-anywhere">{image.filename}</p>
        <p className="text-caption text-subtle-foreground">
          {(version === "original"
            ? [
                natural && `${natural.width} × ${natural.height}`,
                attrs?.mediaType.split("/").at(-1)?.toUpperCase(),
                attrs && formatBytes(attrs.size),
                "exact stored bytes",
              ]
            : ["WEBP", "up to 480 × 320", "made from the original"]
          )
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="mt-2 flex gap-2.5 rounded-md bg-accent px-3.5 py-3 text-label/[19px] text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {version === "original"
            ? "Preview is a lighter copy for fast loading. Region comments and Download always use this original."
            : "This lighter copy loads fast. Region comments and Download always use the original file."}
        </p>
      </InspectorSection>
      <AltText
        // A saved Revision resets an open editor to the stored text.
        key={detail.revision}
        detail={detail}
        assetId={image.assetId}
        alt={attrs?.alt ?? ""}
      />
      {url !== undefined && (
        <InspectorSection
          label="Source"
          aside={
            <span className="text-caption text-subtle-foreground">
              External link, not stored
            </span>
          }
        >
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-label wrap-anywhere text-link hover:underline"
          >
            {url.replace(/^https?:\/\/(?<www>www\.)?/u, "")}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        </InspectorSection>
      )}
    </>
  );
};

const ViewerRegions = ({
  draft,
  natural,
  panning,
  select,
  onDrawn,
}: {
  draft: ReturnType<typeof useRegionCommentDraft>;
  natural: Size;
  panning: boolean;
  select: (id: string) => void;
  onDrawn: () => void;
}) => (
  <>
    <ImageRegionMarkers
      comments={draft.comments}
      selectedId={draft.draft === null ? draft.selected?.id : undefined}
      hoveredId={draft.draft === null ? draft.hoveredId : undefined}
      editingId={draft.draft?.comment?.id}
      drafting={draft.draft !== null}
      onSelect={!panning && draft.draft === null ? select : undefined}
    />
    {!panning && (
      <RegionDraftSelection draft={draft} size={natural} onDrawn={onDrawn} />
    )}
  </>
);

const focusOnMount = (button: HTMLButtonElement | null) => {
  button?.focus({ preventScroll: true });
};

// Image inspection (Paper 05.4): the stored original with zoom, fit,
// Download and its region comments.
export const ImageViewer = ({
  detail,
  image,
  origin,
  onClose,
}: {
  detail: ItemDetail;
  image: ViewedImage;
  origin?: ItemOrigin;
  onClose: () => void;
}) => {
  const [natural, setNatural] = useState<Size | null>(null);
  const [failed, setFailed] = useState(false);
  const inspector = useInspectorState();
  const [panning, setPanning] = useState(false);
  const [version, setVersion] = useState<ImageVersion>("original");
  const zoom = useZoom(natural);
  const draft = useRegionCommentDraft(detail, image.assetId);
  const [tab, setTab] = useState(
    draft.comments.length > 0 ? "comments" : "info"
  );
  const selectRegion = (id: string) => {
    setTab("comments");
    inspector.handleOpenChange(true);
    draft.setSelectedId(draft.selected?.id === id ? null : id);
  };
  // Below `lg` the comment is written in a sheet over the image. Opening it
  // focuses the text; beside the image, drawing took that focus.
  const writeComment = () => {
    if (inspector.docked) {
      draft.focusText();
    } else {
      inspector.handleOpenChange(true);
    }
  };
  // Escape cancels an open region comment draft, then leaves the viewer.
  const handleEscape = () => {
    if (draft.draft === null) {
      onClose();
    } else {
      draft.dismiss();
    }
  };
  useHotkey("Escape", handleEscape, { ignoreDefaultPrevented: true });
  const scroller = useRef<HTMLElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const url = sourceUrl(detail);
  const alt =
    assetReferences(detail.content).find(
      ({ assetId }) => assetId === image.assetId
    )?.alt ?? "";
  // The canvas keeps the original's geometry, so the preview scales up into
  // the same frame and region markers stay in place.
  const recordSize = useCallback((element: HTMLImageElement | null) => {
    if (
      element &&
      element.naturalWidth > 0 &&
      element.dataset.version === "original"
    ) {
      setNatural({
        width: element.naturalWidth,
        height: element.naturalHeight,
      });
    }
  }, []);
  const panStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    const element = scroller.current;
    if (!panning || !element || event.button !== 0) {
      return;
    }
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const panMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const element = scroller.current;
    if (drag.current && element) {
      element.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
      element.scrollTop = drag.current.top - (event.clientY - drag.current.y);
    }
  };
  const width = natural ? natural.width * zoom.scale : undefined;
  const height = natural ? natural.height * zoom.scale : undefined;
  return (
    <div
      data-page="flush"
      className="flex h-[calc(100dvh-64px)] min-h-0 flex-col"
    >
      <div className="flex h-15 shrink-0 items-center justify-between gap-4 border-b border-divider pr-4 pl-5">
        <div className="flex min-w-0 flex-1 basis-0 items-center gap-2">
          <Button
            // The viewer replaces the page: start keyboard focus at its exit.
            ref={focusOnMount}
            variant="ghost"
            size="icon-sm"
            aria-label="Back to Item"
            className="text-muted-foreground [&_svg]:size-4"
            onClick={onClose}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <h1 className="flex min-w-0 items-center gap-2 text-label">
            <span className="truncate font-semibold">{detail.title}</span>
            <span
              aria-hidden="true"
              className="text-subtle-foreground max-sm:hidden"
            >
              /
            </span>
            <span className="truncate text-muted-foreground max-sm:hidden">
              {image.filename}
            </span>
          </h1>
        </div>
        <ViewerStepper detail={detail} origin={origin} />
        <div className="flex flex-1 basis-0 items-center justify-end gap-2">
          {url !== undefined && (
            // Below `lg` the Inspector's Source section links it.
            <span className="hidden lg:contents">
              <OpenSource url={url} />
            </span>
          )}
          <DownloadButton
            path={`/api/assets/${image.assetId}`}
            filename={image.filename}
            label="Download original"
            text="Download original"
            variant={draft.draft === null ? "default" : "outline"}
            className="[&_svg]:size-3.5 max-sm:[&>span]:sr-only"
          />
          <HeaderDivider />
          <InspectorToggle
            everywhere
            open={inspector.open}
            onOpenChange={inspector.handleOpenChange}
          />
          <ItemMoreMenu detail={detail} refreshing={false} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col bg-code">
          <div className="relative flex min-h-0 flex-1 flex-col">
            <section
              ref={scroller}
              aria-label="Original image"
              className={cn(
                "min-h-0 flex-1 overflow-auto px-4 pt-8 pb-22 sm:px-16",
                panning && "cursor-grab active:cursor-grabbing"
              )}
              onPointerDown={panStart}
              onPointerMove={panMove}
              onPointerUp={() => {
                drag.current = null;
              }}
            >
              <div
                ref={zoom.frame}
                className="flex size-full min-h-80 items-center justify-center"
              >
                {failed ? (
                  <p role="alert" className="text-label text-muted-foreground">
                    Unable to show this image. Download the original instead.
                  </p>
                ) : (
                  <div
                    // The scaled size is the image's own; the border sits
                    // outside it so small originals keep their pixels.
                    className="relative box-content shrink-0 overflow-visible rounded-md border border-divider bg-code"
                    style={{ width, height }}
                  >
                    <img
                      ref={recordSize}
                      src={imageSource(image.assetId, version)}
                      data-version={version}
                      alt={alt === "" ? image.filename : alt}
                      draggable={false}
                      className={cn(
                        "block size-full rounded-md select-none",
                        natural === null && "invisible"
                      )}
                      onLoad={(event) => {
                        recordSize(event.currentTarget);
                      }}
                      onError={() => {
                        setFailed(true);
                      }}
                    />
                    {natural && (
                      <ViewerRegions
                        draft={draft}
                        natural={natural}
                        panning={panning}
                        select={selectRegion}
                        onDrawn={writeComment}
                      />
                    )}
                  </div>
                )}
              </div>
            </section>
            {draft.draft !== null && !inspector.docked ? (
              <RegionDraftBar draft={draft} onWrite={writeComment} />
            ) : (
              <ZoomToolbar
                zoom={zoom}
                pan={{
                  active: panning,
                  toggle: () => {
                    setPanning(!panning);
                  },
                }}
                version={{ value: version, change: setVersion }}
              />
            )}
          </div>
          <Filmstrip detail={detail} origin={origin} />
        </div>
        <ResponsiveInspector state={inspector} label="Image details">
          <InspectorFrame label="Image details" className="bg-background">
            <h2 className="sr-only">Image details</h2>
            <Tabs
              value={tab}
              onValueChange={(value) => {
                if (typeof value === "string") {
                  setTab(value);
                }
              }}
              className="min-h-0 flex-1 gap-0"
            >
              <div className="flex h-12 shrink-0 items-end justify-between border-b border-divider px-5">
                <TabsList
                  variant="line"
                  className="h-12 gap-5 border-0 group-data-[orientation=horizontal]/tabs:p-0"
                >
                  <TabsTrigger
                    value="info"
                    className="h-12 group-data-[orientation=horizontal]/tabs:group-data-[variant=line]/tabs-list:h-12 group-data-[orientation=horizontal]/tabs:group-data-[variant=line]/tabs-list:pb-0"
                  >
                    Info
                  </TabsTrigger>
                  <TabsTrigger
                    value="comments"
                    className="h-12 group-data-[orientation=horizontal]/tabs:group-data-[variant=line]/tabs-list:h-12 group-data-[orientation=horizontal]/tabs:group-data-[variant=line]/tabs-list:pb-0"
                  >
                    Region comments
                    <span className="text-caption text-subtle-foreground tabular-nums">
                      {draft.comments.length}
                    </span>
                  </TabsTrigger>
                </TabsList>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close Inspector"
                  className="self-center text-subtle-foreground"
                  onClick={() => {
                    inspector.handleOpenChange(false);
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
              <TabsContent value="info" className="min-h-0 overflow-y-auto">
                <ImageInfo
                  detail={detail}
                  image={image}
                  natural={natural}
                  zoom={zoom}
                  version={version}
                />
              </TabsContent>
              <TabsContent value="comments" className="flex min-h-0 flex-col">
                <RegionComments
                  draft={draft}
                  size={failed ? null : natural}
                  onAdd={() => {
                    // Uncovers the image so its region can be drawn.
                    if (!inspector.docked) {
                      inspector.handleOpenChange(false);
                    }
                  }}
                />
              </TabsContent>
            </Tabs>
          </InspectorFrame>
        </ResponsiveInspector>
      </div>
      <RegionDraftQuestion draft={draft} />
    </div>
  );
};
