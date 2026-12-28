import { ImageOffIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// The draft File is the source of truth. Its temporary browser URL is never
// persisted or sent to the server.
export const CaptureImagePreview = ({
  file,
  alt,
  onDimensions,
}: {
  file: File;
  alt: string;
  onDimensions?: (size: { width: number; height: number }) => void;
}) => {
  const imageRef = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const image = imageRef.current;
    const url = URL.createObjectURL(file);
    if (image) {
      image.src = url;
    }
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return failed ? (
    <output className="flex items-center gap-2 text-sm text-muted-foreground">
      <ImageOffIcon aria-hidden="true" className="size-4 shrink-0" />
      Preview unavailable. You can still save the original file.
    </output>
  ) : (
    <img
      ref={imageRef}
      draggable={false}
      alt={alt || `Preview: ${file.name}`}
      className="pointer-events-none max-h-[260px] max-w-full rounded-sm object-contain"
      onLoad={({ currentTarget }) => {
        onDimensions?.({
          width: currentTarget.naturalWidth,
          height: currentTarget.naturalHeight,
        });
      }}
      onError={() => {
        setFailed(true);
      }}
    />
  );
};
