import { Lightbox } from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";

import { DownloadContent } from "./detail-actions";

import "yet-another-react-lightbox/styles.css";

export default function ImageInspector({
  assetId,
  filename,
  onClose,
}: {
  assetId: string;
  filename: string;
  onClose: () => void;
}) {
  return (
    <Lightbox
      open
      close={onClose}
      slides={[{ src: `/api/assets/${assetId}?view=inline`, alt: filename }]}
      labels={{ Lightbox: `Inspect ${filename}` }}
      plugins={[Zoom]}
      carousel={{ finite: true, imageFit: "contain", preload: 0 }}
      render={{ buttonPrev: () => null, buttonNext: () => null }}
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
