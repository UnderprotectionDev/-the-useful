import { ImageOffIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// The draft File is the source of truth. Its temporary browser URL is never
// persisted or sent to the server.
export const CaptureImagePreview = ({
  file,
  alt,
}: {
  file: File;
  alt: string;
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
    <output className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm text-muted-foreground">
      <ImageOffIcon aria-hidden="true" className="size-4 shrink-0" />
      Preview unavailable. You can still save the original file.
    </output>
  ) : (
    <div className="flex min-h-24 items-center justify-center overflow-hidden rounded-lg border bg-muted/40 p-2">
      <img
        ref={imageRef}
        alt={alt || `Preview: ${file.name}`}
        className="max-h-64 max-w-full rounded-md object-contain"
        onError={() => {
          setFailed(true);
        }}
      />
    </div>
  );
};
