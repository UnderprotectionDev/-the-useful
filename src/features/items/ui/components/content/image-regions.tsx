import {
  ImageCropper,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperSelection,
  ImageCropperViewport,
} from "@ui-sdk/react/image-cropper";
import type { ImageCrop } from "@ui-sdk/react/image-cropper";
import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { ImageRegion, RegionComment } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

const RegionBox = ({
  region,
  className,
  children,
}: {
  region: ImageRegion;
  className: string;
  children?: ReactNode;
}) => {
  const style: CSSProperties & Record<`--region-${string}`, string> = {
    "--region-x": `${region.x * 100}%`,
    "--region-y": `${region.y * 100}%`,
    "--region-width": `${region.width * 100}%`,
    "--region-height": `${region.height * 100}%`,
  };
  return (
    <div
      className={cn(
        "absolute top-(--region-y) left-(--region-x) h-(--region-height) w-(--region-width) rounded-md border",
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
};

const markerNumber =
  "absolute -top-3 -left-3 flex size-6 items-center justify-center rounded-full border text-caption leading-none font-bold tabular-nums";

export const ImageRegionMarkers = ({
  comments,
  selectedId,
  hoveredId,
  editingId,
  drafting = false,
  onSelect,
}: {
  comments: RegionComment[];
  selectedId?: string | null;
  hoveredId?: string | null;
  editingId?: string;
  drafting?: boolean;
  onSelect?: (id: string) => void;
}) => {
  const selected = comments.find(({ id }) => id === selectedId);
  return (
    <div className="pointer-events-none absolute inset-0">
      {selected && (
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden rounded-md"
        >
          <RegionBox
            region={selected.region}
            className="border-0 shadow-[0_0_0_200vmax_var(--color-scrim)]"
          />
        </div>
      )}
      {comments.map(({ id, region }, index) => {
        if (id === editingId) {
          return null;
        }
        const active = id === selectedId;
        const emphasized = active || id === hoveredId;
        return (
          <RegionBox
            className={cn(
              "shadow-[0_0_0_1px_var(--color-scrim)]",
              drafting ? "border-foreground/35" : "border-foreground/70",
              emphasized && "z-10 border-2 border-foreground"
            )}
            key={id}
            region={region}
          >
            <span
              aria-hidden="true"
              className={cn(
                markerNumber,
                "border-border-badge bg-popover text-foreground",
                emphasized && "border-foreground",
                active && "bg-foreground text-background"
              )}
            >
              {index + 1}
            </span>
            {onSelect && (
              <Button
                aria-label={`Select region ${index + 1}`}
                aria-pressed={active}
                variant="ghost"
                className="pointer-events-auto absolute inset-0 size-full min-w-0 rounded-sm p-0 before:absolute before:-top-3 before:-left-3 before:size-6 before:rounded-full hover:bg-transparent"
                onClick={() => {
                  onSelect(id);
                }}
              />
            )}
          </RegionBox>
        );
      })}
    </div>
  );
};

// The dashed line is light; its dark halo keeps it visible on light images.
const draftOutline =
  "border-2 border-dashed border-foreground shadow-[0_0_0_1px_var(--color-scrim),inset_0_0_0_1px_var(--color-scrim)]";

const coordinateScale = 10_000;
const coordinate = (fraction: number) =>
  Math.round(Math.min(1, Math.max(0, fraction)) * coordinateScale);
const imagePoint = ({ clientX, clientY, currentTarget }: PointerEvent) => {
  const { left, top, width, height } = currentTarget.getBoundingClientRect();
  return {
    x: coordinate((clientX - left) / width),
    y: coordinate((clientY - top) / height),
  };
};

type ImagePoint = ReturnType<typeof imagePoint>;
const rectangle = (start: ImagePoint, end: ImagePoint): ImageRegion => ({
  x: Math.min(start.x, end.x) / coordinateScale,
  y: Math.min(start.y, end.y) / coordinateScale,
  width: Math.abs(start.x - end.x) / coordinateScale,
  height: Math.abs(start.y - end.y) / coordinateScale,
});

const DrawRegion = ({
  onSelect,
  onDrawn,
}: {
  onSelect: (region: ImageRegion) => void;
  onDrawn: () => void;
}) => {
  const gesture = useRef<{ origin: ImagePoint; pointerId: number } | null>(
    null
  );
  const [drawing, setDrawing] = useState<ImageRegion | null>(null);
  const clear = () => {
    gesture.current = null;
    setDrawing(null);
  };
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-20 cursor-crosshair touch-none"
      onPointerDown={(event) => {
        if (event.button === 0 && gesture.current === null) {
          gesture.current = {
            origin: imagePoint(event),
            pointerId: event.pointerId,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      }}
      onPointerMove={(event) => {
        if (gesture.current?.pointerId === event.pointerId) {
          setDrawing(rectangle(gesture.current.origin, imagePoint(event)));
        }
      }}
      onPointerUp={(event) => {
        if (gesture.current?.pointerId === event.pointerId) {
          const next = rectangle(gesture.current.origin, imagePoint(event));
          if (next.width > 0 && next.height > 0) {
            onSelect(next);
          }
          clear();
          onDrawn();
        }
      }}
      onLostPointerCapture={(event) => {
        if (gesture.current?.pointerId === event.pointerId) {
          clear();
        }
      }}
    >
      {drawing && (
        <RegionBox
          className={cn("pointer-events-none", draftOutline)}
          region={drawing}
        />
      )}
    </div>
  );
};

const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

export const ImageRegionSelection = ({
  size,
  region,
  number,
  onSelect,
  onDrawn,
}: {
  size: { width: number; height: number };
  region: ImageRegion | null;
  number: number;
  onSelect: (region: ImageRegion) => void;
  onDrawn: () => void;
}) => {
  const crop: ImageCrop | undefined = region
    ? {
        x: region.x * size.width,
        y: region.y * size.height,
        width: region.width * size.width,
        height: region.height * size.height,
      }
    : undefined;
  // The cropper measures intrinsic dimensions from an image source. Give it
  // the viewer's dimensions without reloading the private original.
  const geometrySource = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"/>`
  )}`;
  return (
    <>
      <DrawRegion onSelect={onSelect} onDrawn={onDrawn} />
      {crop && (
        <ImageCropper
          aria-label={`Adjust region ${number}`}
          className="pointer-events-none absolute inset-0 z-20"
          src={geometrySource}
          crop={crop}
          onCropChange={(next, details) => {
            if (details.reason !== "drag" && details.reason !== "step-key") {
              details.cancel();
              return;
            }
            const adjusted = rectangle(
              {
                x: coordinate(next.x / size.width),
                y: coordinate(next.y / size.height),
              },
              {
                x: coordinate((next.x + next.width) / size.width),
                y: coordinate((next.y + next.height) / size.height),
              }
            );
            if (adjusted.width > 0 && adjusted.height > 0) {
              onSelect(adjusted);
            }
          }}
        >
          <ImageCropperViewport className="relative size-full">
            <ImageCropperImage alt="" className="opacity-0" />
            <ImageCropperSelection
              className={cn(
                "pointer-events-auto cursor-move touch-none focus-visible:focus-ring",
                draftOutline
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  markerNumber,
                  "pointer-events-none -top-7 -left-7 border-foreground bg-background text-foreground"
                )}
              >
                {number}
              </span>
            </ImageCropperSelection>
            {handles.map((position) => (
              <ImageCropperHandle
                key={position}
                position={position}
                className={cn(
                  "pointer-events-auto z-10 size-4 -translate-1/2 touch-none focus-visible:focus-ring",
                  position.length === 2 &&
                    "after:absolute after:inset-[5px] after:bg-foreground after:shadow-[0_0_0_1px_var(--color-scrim)]",
                  (position === "nw" || position === "se") &&
                    "cursor-nwse-resize",
                  (position === "ne" || position === "sw") &&
                    "cursor-nesw-resize",
                  (position === "n" || position === "s") && "cursor-ns-resize",
                  (position === "e" || position === "w") && "cursor-ew-resize"
                )}
              />
            ))}
          </ImageCropperViewport>
        </ImageCropper>
      )}
    </>
  );
};
