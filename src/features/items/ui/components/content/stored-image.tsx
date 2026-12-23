import { Maximize } from "lucide-react";
import { createContext, useCallback, useContext, useState } from "react";

import { Button } from "@/components/ui/button";
import type { ItemDetail } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

import { ImageRegionMarkers } from "./image-regions";
import { originalImageSize } from "./image-size";
import type { ImageSize } from "./image-size";
import { InspectImage } from "./inspect-image";

export const RegionCommentItemContext = createContext<Pick<
  ItemDetail,
  "id" | "revision" | "regionComments" | "imageSizes"
> | null>(null);

export interface ViewedImage {
  assetId: string;
  filename: string;
  alt?: string | null;
}

// The Item page opens stored images in its own viewer (Paper 05.4); other
// pages fall back to the lightbox.
export const ImageViewerContext = createContext<
  ((image: ViewedImage) => void) | null
>(null);

// The image whose Inspect button takes focus back when the viewer closes.
export const ImageViewerReturnContext = createContext<{
  current: string | null;
} | null>(null);

// A stored image in Content (Paper 05.1 figure): its screen copy on a code-black
// frame, its region markers, an Inspect button and a caption.
export const StoredImage = ({
  assetId,
  filename,
  alt,
  presentation,
  caption,
  captionDetails,
  onSize,
}: {
  assetId: string;
  filename: string;
  alt?: string | null;
  presentation?: "cover" | "file";
  caption?: React.ReactNode;
  captionDetails?: string;
  onSize?: (size: ImageSize) => void;
}) => {
  const item = useContext(RegionCommentItemContext);
  const stored = item?.imageSizes?.[assetId];
  const openViewer = useContext(ImageViewerContext);
  const returningRef = useContext(ImageViewerReturnContext);
  const comments =
    item?.regionComments.filter((comment) => comment.assetId === assetId) ?? [];
  const [size, setSize] = useState<ImageSize | null>(null);
  const [failed, setFailed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const recordImageSize = useCallback(
    (image: HTMLImageElement | null) => {
      const dimensions = image && originalImageSize(image, stored);
      if (dimensions) {
        setSize(dimensions);
        onSize?.(dimensions);
      }
    },
    [onSize, stored]
  );
  if (failed) {
    return (
      <p
        role="alert"
        className="w-full rounded-md border border-divider bg-code p-4 text-label text-muted-foreground"
      >
        Preview unavailable. Download the original image to inspect it.
      </p>
    );
  }
  return (
    <figure
      className={cn(
        "flex w-full flex-col gap-3",
        presentation === "file" && "min-h-0 flex-1"
      )}
    >
      <div
        className={cn(
          "relative w-full overflow-hidden bg-code",
          presentation === "file"
            ? "flex min-h-60 flex-1 items-center justify-center"
            : "rounded-md border border-divider",
          presentation === "cover" &&
            "flex h-[248px] items-center justify-center"
        )}
      >
        <div className="relative mx-auto w-fit max-w-full">
          <img
            ref={recordImageSize}
            src={`/api/assets/${assetId}?view=screen`}
            alt={alt ?? filename}
            draggable={false}
            // React preloads other images ahead of the page's scripts, which
            // then wait for a free connection before the page accepts clicks.
            fetchPriority="low"
            className={cn(
              "block max-h-[75vh] max-w-full object-contain",
              presentation === "cover" && "max-h-[246px]"
            )}
            onLoad={(event) => {
              recordImageSize(event.currentTarget);
            }}
            onError={() => {
              setFailed(true);
            }}
          />
          <ImageRegionMarkers comments={comments} />
        </div>
        <Button
          ref={(button: HTMLButtonElement | null) => {
            if (button !== null && returningRef?.current === assetId) {
              returningRef.current = null;
              button.focus({ preventScroll: true });
            }
          }}
          size="sm"
          variant="secondary"
          aria-label={`Inspect image: ${filename}`}
          className="absolute right-4 bottom-4 bg-popover shadow-[0_4px_16px_var(--color-scrim)] hover:bg-selection"
          onClick={() => {
            if (openViewer) {
              openViewer({ assetId, filename, alt });
            } else {
              setInspecting(true);
            }
          }}
        >
          <Maximize aria-hidden="true" />
          Inspect
        </Button>
      </div>
      {presentation !== "file" && (
        <figcaption className="flex items-start justify-between gap-6 px-1">
          <span className="min-w-0 flex-1 text-label/[19px] text-subtle-foreground">
            {caption ?? alt}
          </span>
          <span className="max-w-60 shrink truncate text-caption/[19px] text-subtle-foreground">
            {(captionDetails === undefined
              ? [filename, size && `${size.width} × ${size.height}`]
              : [size && `${size.width} × ${size.height}`, captionDetails]
            )
              .filter(Boolean)
              .join(" · ")}
          </span>
        </figcaption>
      )}
      {inspecting && (
        <InspectImage
          assetId={assetId}
          filename={filename}
          size={size}
          comments={comments}
          onClose={() => {
            setInspecting(false);
          }}
        />
      )}
    </figure>
  );
};
