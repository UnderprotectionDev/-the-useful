import { useState } from "react";

import type {
  BrowseItemSummary,
  GalleryItemPreview,
} from "@/features/items/schemas";
import { HighlightedCode } from "@/features/items/ui/components/content/highlighted-code";
import { cn } from "@/lib/utils";

// Host of the first Source, else the code filename and how many files the
// Item holds: "linear.app", "tab-bar.tsx · 2 files".
export const itemSourceLabel = (
  preview: GalleryItemPreview | undefined
): string | undefined => {
  if (!preview) {
    return undefined;
  }
  const host = URL.parse(preview.url ?? "")?.hostname.replace(/^www\./u, "");
  if (host !== undefined && host !== "") {
    return host;
  }
  const { filename } = preview;
  const files = new Set(preview.files);
  if (filename !== null && filename !== "") {
    files.add(filename);
  }
  const [first] =
    filename !== null && filename !== "" ? [filename] : [...files];
  if (first === undefined) {
    return undefined;
  }
  return files.size > 1 ? `${first} · ${files.size} files` : first;
};

const day = 86_400_000;
const shortDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

// Compact age for dense rows: "12m", "2h", "11d", "3w", then the date.
export const itemAge = (createdAt: string, now: number) => {
  const elapsed = Math.max(0, now - Date.parse(createdAt));
  if (elapsed < day / 24) {
    return `${Math.max(1, Math.floor(elapsed / 60_000))}m`;
  }
  if (elapsed < day) {
    return `${Math.floor(elapsed / (day / 24))}h`;
  }
  if (elapsed < 30 * day) {
    return `${Math.floor(elapsed / day)}d`;
  }
  if (elapsed < 9 * 7 * day) {
    return `${Math.floor(elapsed / (7 * day))}w`;
  }
  return shortDate.format(new Date(createdAt));
};

// A small decorative card of the Item's Content for dense rows: the saved
// image, the first code block with its filename, or the opening text.
export const ItemThumbnail = ({
  entry,
  preview,
  className,
}: {
  entry: Pick<BrowseItemSummary, "title" | "previewAssetId" | "description">;
  preview: GalleryItemPreview | undefined;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);
  const frame = cn(
    "shrink-0 overflow-hidden rounded-sm border border-border",
    className
  );
  if (entry.previewAssetId !== null && !failed) {
    return (
      <div aria-hidden="true" className={cn(frame, "bg-card")}>
        <img
          alt=""
          className="size-full object-cover"
          loading="lazy"
          src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
          onError={() => {
            setFailed(true);
          }}
        />
      </div>
    );
  }
  if (preview?.code !== null && preview?.code !== undefined) {
    return (
      <div aria-hidden="true" className={cn(frame, "flex flex-col bg-code")}>
        {preview.filename !== null && preview.filename !== "" && (
          <div className="flex h-[15px] shrink-0 items-end border-b border-border bg-card pl-1">
            <span className="flex h-3.5 items-center truncate rounded-t-[3px] bg-code px-[5px] font-mono text-[8px] leading-2.5 text-muted-foreground">
              {preview.filename}
            </span>
          </div>
        )}
        <HighlightedCode
          text={preview.code}
          language={preview.language ?? ""}
          label={entry.title}
          preview
          className="min-h-0 scrollbar-none overflow-hidden border-0 bg-transparent px-[7px] py-[5px] font-mono text-[8.5px] leading-[11px] whitespace-pre text-code-foreground [&_*]:leading-[11px]"
        />
      </div>
    );
  }
  const excerpt = [preview?.excerpt, entry.description, entry.title].find(
    (text) => text !== undefined && text !== null && text !== ""
  );
  return (
    <div
      aria-hidden="true"
      className={cn(frame, "flex items-center bg-card px-2 py-1.5")}
    >
      <p className="line-clamp-4 font-sans text-[9.5px] leading-[13px] wrap-anywhere text-muted-foreground">
        {excerpt}
      </p>
    </div>
  );
};
