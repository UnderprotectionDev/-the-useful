import { useState } from "react";
import type { CSSProperties } from "react";
import { ImageSlide, Lightbox, isImageSlide } from "yet-another-react-lightbox";
import type { RenderSlideProps, SlideImage } from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";

import type { RegionComment } from "@/features/items/schemas";

import { DownloadContent } from "./detail-actions";
import { ImageRegionMarkers } from "./image-regions";

import "yet-another-react-lightbox/styles.css";

export interface ImageSize {
  width: number;
  height: number;
}

const CommentedSlide = ({
  slide,
  rect,
  offset,
  size,
  comments,
  selectedId,
}: RenderSlideProps & {
  slide: SlideImage;
  size: ImageSize;
  comments: RegionComment[];
  selectedId?: string;
}) => {
  const [loaded, setLoaded] = useState(false);
  const scale = Math.min(rect.width / size.width, rect.height / size.height, 1);
  const style: CSSProperties & Record<`--slide-image-${string}`, string> = {
    "--slide-image-width": `${size.width * scale}px`,
    "--slide-image-height": `${size.height * scale}px`,
  };
  return (
    <div
      className="relative h-(--slide-image-height) w-(--slide-image-width)"
      style={style}
    >
      <ImageSlide
        slide={slide}
        rect={rect}
        offset={offset}
        imageProps={{ className: "size-full" }}
        onLoad={() => {
          setLoaded(true);
        }}
      />
      {loaded && (
        <ImageRegionMarkers comments={comments} selectedId={selectedId} />
      )}
    </div>
  );
};

export default function ImageInspector({
  assetId,
  filename,
  size = null,
  comments,
  selectedId,
  onClose,
}: {
  assetId: string;
  filename: string;
  size?: ImageSize | null;
  comments?: RegionComment[];
  selectedId?: string;
  onClose: () => void;
}) {
  return (
    <Lightbox
      open
      close={onClose}
      slides={[
        { src: `/api/assets/${assetId}?view=inline`, alt: filename, ...size },
      ]}
      labels={{ Lightbox: `Inspect ${filename}` }}
      plugins={[Zoom]}
      carousel={{ finite: true, imageFit: "contain", preload: 0 }}
      render={{
        buttonPrev: () => null,
        buttonNext: () => null,
        slide: ({ slide, ...props }) =>
          size &&
          comments !== undefined &&
          comments.length > 0 &&
          isImageSlide(slide) ? (
            <CommentedSlide
              {...props}
              slide={slide}
              size={size}
              comments={comments}
              selectedId={selectedId}
            />
          ) : null,
      }}
      toolbar={{
        buttons: [
          <DownloadContent
            key={assetId}
            assetId={assetId}
            filename={filename}
          />,
          "close",
        ],
      }}
      zoom={{ scrollToZoom: true }}
    />
  );
}
