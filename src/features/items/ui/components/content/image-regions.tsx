import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";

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
        "absolute top-(--region-y) left-(--region-x) h-(--region-height) w-(--region-width) border shadow-[0_0_0_1px_rgb(0_0_0/0.6)]",
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
};

export const ImageRegionMarkers = ({
  comments,
  selectedId,
}: {
  comments: RegionComment[];
  selectedId?: string | null;
}) => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0">
    {comments.map(({ id, region }, index) => (
      <RegionBox
        className={
          id === selectedId
            ? "z-10 border-dashed border-white bg-white/5"
            : "border-dashed border-white/85"
        }
        key={id}
        region={region}
      >
        <span className="absolute -top-2.5 -left-2.5 flex size-[18px] items-center justify-center rounded-full border border-white bg-background text-[10px] leading-none font-semibold text-white">
          {index + 1}
        </span>
      </RegionBox>
    ))}
  </div>
);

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

export const ImageRegionSelection = ({
  region,
  onSelect,
}: {
  region: ImageRegion | null;
  onSelect: (region: ImageRegion) => void;
}) => {
  const gesture = useRef<{ origin: ImagePoint; pointerId: number } | null>(
    null
  );
  const [drawing, setDrawing] = useState<ImageRegion | null>(null);
  const clear = () => {
    gesture.current = null;
    setDrawing(null);
  };
  const visible = drawing ?? region;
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
        }
      }}
      onLostPointerCapture={(event) => {
        if (gesture.current?.pointerId === event.pointerId) {
          clear();
        }
      }}
    >
      {visible && (
        <RegionBox
          className="pointer-events-none border-dashed border-white/90 bg-white/5"
          region={visible}
        />
      )}
    </div>
  );
};
