import { useState } from "react";

import type {
  BrowseItemSummary,
  GalleryItemPreview,
} from "@/features/items/schemas";
import { HighlightedCode } from "@/features/items/ui/components/content/detail-content";
import { cn } from "@/lib/utils";

const CodePreview = ({
  title,
  preview,
  code,
  cornerControl,
  className,
}: {
  title: string;
  preview: GalleryItemPreview;
  code: string;
  cornerControl: boolean;
  className?: string;
}) => (
  <div
    className={cn(
      "aspect-[4/3] overflow-hidden rounded-xl border border-divider bg-code",
      className
    )}
    aria-hidden="true"
  >
    <div
      className={cn(
        "flex gap-3 truncate border-b border-divider px-3 py-2 text-caption text-muted-foreground",
        cornerControl && "pl-10"
      )}
    >
      <span className="text-code-foreground">{preview.filename ?? "Code"}</span>
      {preview.files
        .filter((file) => file !== preview.filename)
        .slice(0, 2)
        .map((file) => (
          <span className="truncate" key={file}>
            {file}
          </span>
        ))}
    </div>
    <HighlightedCode
      text={code}
      language={preview.language ?? ""}
      label={title}
      preview
      className="max-h-none border-0 bg-code p-3 text-xs leading-[19px]"
    />
  </div>
);

export const GalleryPreview = ({
  entry,
  preview,
  large = false,
  cornerControl = false,
  className,
}: {
  entry: BrowseItemSummary;
  preview?: GalleryItemPreview;
  // Large previews load the inline original instead of the bounded thumbnail.
  large?: boolean;
  // A selection checkbox sits in the top-left corner; keep labels clear of it.
  cornerControl?: boolean;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);
  if (entry.previewAssetId !== null && !failed) {
    return (
      <div
        className={cn(
          "aspect-[4/3] overflow-hidden rounded-xl bg-card",
          className
        )}
      >
        <img
          alt={`Preview of ${entry.title}`}
          className={cn("size-full", large ? "object-contain" : "object-cover")}
          loading="lazy"
          src={`/api/assets/${entry.previewAssetId}?view=${large ? "inline" : "thumbnail"}`}
          onError={() => {
            setFailed(true);
          }}
        />
      </div>
    );
  }
  if (preview?.code !== null && preview?.code !== undefined) {
    return (
      <CodePreview
        title={entry.title}
        preview={preview}
        code={preview.code}
        cornerControl={cornerControl}
        className={className}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex aspect-[4/3] flex-col gap-2 overflow-hidden rounded-xl border border-divider bg-card p-5",
        className
      )}
      aria-hidden="true"
    >
      <p
        className={cn(
          "text-caption text-muted-foreground",
          // Share the checkbox row: centred on it and starting after it.
          cornerControl && "-mt-2.5 flex min-h-5 items-center pl-[18px]"
        )}
      >
        {entry.itemType ?? "Item"}
      </p>
      <p className="text-xl font-semibold wrap-anywhere">
        {preview?.heading ?? entry.title}
      </p>
      {preview && (
        <p className="line-clamp-4 text-body-sm text-muted-foreground">
          {preview.excerpt}
        </p>
      )}
      {preview && preview.relatedPreviewIds.length > 0 && (
        <div className="mt-auto flex gap-1">
          {preview.relatedPreviewIds.map((id) => (
            <img
              key={id}
              alt=""
              loading="lazy"
              className="h-10 w-14 rounded-sm object-cover"
              src={`/api/assets/${id}?view=thumbnail`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
