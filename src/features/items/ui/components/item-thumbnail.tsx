import { useState } from "react";

import { TickIcon } from "@/components/ui/icons";
import type {
  BrowseItemSummary,
  GalleryItemPreview,
  PreviewLine,
} from "@/features/items/schemas";
import { HighlightedCode } from "@/features/items/ui/components/content/highlighted-code";
import {
  savedLink,
  SavedLinkFace,
} from "@/features/items/ui/components/saved-link";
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

const TemplateText = ({ text }: { text: string }) =>
  text.split(/(?<variable>\{\{[^}]*\}\})/u).map((part, index) =>
    part.startsWith("{{") ? (
      <span
        key={index}
        className="flex h-[13px] items-center rounded-[3px] border border-dashed border-input px-[3px] font-mono text-[8.5px] leading-2.5 font-normal text-foreground"
      >
        {part.slice(2, -2).trim()}
      </span>
    ) : (
      part
    )
  );

const Step = ({ line, number }: { line: PreviewLine; number: number }) => (
  <span className="flex items-center gap-[5px]">
    {line.done ? (
      <span className="grid size-[11px] shrink-0 place-items-center rounded-full bg-selected-ring">
        <TickIcon className="size-[7px] stroke-[3.5] text-background" />
      </span>
    ) : (
      <span className="grid size-[11px] shrink-0 place-items-center rounded-full border border-border-badge font-mono text-[7px] leading-2 text-muted-foreground">
        {number}
      </span>
    )}
    <span
      className={cn(
        "truncate leading-3",
        line.done ? "text-subtle-foreground" : "text-muted-foreground"
      )}
    >
      {line.text}
    </span>
  </span>
);

// The opening lines as Paper 03 and 08 draw them: a quote, numbered steps, a
// template heading with its variables, or a note on ruled lines.
const Opening = ({ lines, frame }: { lines: PreviewLine[]; frame: string }) => {
  const [first] = lines;
  if (first?.type === "quote") {
    return (
      <div
        aria-hidden="true"
        className={cn(
          frame,
          "flex gap-1 border-border-raised bg-accent py-[7px] pr-2 pl-[7px]"
        )}
      >
        <span className="text-[18px] leading-4 font-bold text-border-badge">
          “
        </span>
        <span className="line-clamp-4 text-[10px] leading-3 font-semibold tracking-[-0.01em] text-foreground">
          {first.text}
        </span>
      </div>
    );
  }
  if (first?.type === "step") {
    return (
      <div
        aria-hidden="true"
        className={cn(
          frame,
          "flex flex-col justify-center gap-1 bg-card px-2 py-1.5 text-[9px]"
        )}
      >
        {lines.slice(0, 3).map((line, index) => (
          <Step key={index} line={line} number={index + 1} />
        ))}
      </div>
    );
  }
  const [, second] = lines;
  if (first?.type === "heading" && first.text.includes("{{")) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          frame,
          "flex flex-col justify-center gap-1 bg-card px-2 py-1.5"
        )}
      >
        <span className="flex items-center gap-[3px] text-[9px] leading-3 font-bold whitespace-nowrap">
          <span className="font-mono text-border-badge">##</span>
          <TemplateText text={first.text} />
        </span>
        <span className="line-clamp-2 text-[9.5px] leading-3 text-muted-foreground">
          {second?.text}
        </span>
      </div>
    );
  }
  const note = first?.type === "heading" ? second?.text : first?.text;
  return (
    <div
      aria-hidden="true"
      className={cn(frame, "flex flex-col bg-card px-2 pt-[5px] text-[9px]")}
    >
      {first?.type === "heading" && (
        <span className="shrink-0 truncate border-b border-border pb-px leading-3 font-semibold text-muted-foreground">
          {first.text}
        </span>
      )}
      <span className="bg-[repeating-linear-gradient(transparent_0_12px,var(--color-divider)_12px_13px)] leading-[13px] wrap-anywhere text-subtle-foreground">
        {note}
      </span>
    </div>
  );
};

// A small decorative card of the Item's Content for dense rows: the saved
// image, the first code block with its filename, or the opening lines.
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
          className="min-h-0 scrollbar-none overflow-hidden border-0 bg-transparent p-1.5 font-mono text-[6.6px] leading-[8.5px] whitespace-pre text-code-foreground [&_*]:leading-[8.5px]"
        />
      </div>
    );
  }
  const link = savedLink(preview);
  if (link) {
    return (
      <div className={cn(frame, "bg-card")}>
        <SavedLinkFace link={link} small />
      </div>
    );
  }
  if (preview !== undefined && preview.opening.length > 0) {
    return <Opening lines={preview.opening} frame={frame} />;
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
