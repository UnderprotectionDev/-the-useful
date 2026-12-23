import { LinkIcon } from "lucide-react";
import { useState } from "react";

import type { LinkMetadata } from "@/features/items/schemas";
import { sourceHost } from "@/features/items/ui/forms/capture-kind";

const listFormat = new Intl.ListFormat("en-GB", { type: "conjunction" });

const contents = (parts: string[]) => {
  const text = listFormat.format(parts);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

// What the page offers about itself: its share image, icon and address
// (Paper 04.1 and 17.2). The browser reads both images from the page's own
// site; nothing is stored until the draft is saved.
export const CaptureLinkPreview = ({
  url,
  metadata: { title, image, favicon },
}: {
  url: string;
  metadata: LinkMetadata;
}) => {
  const [failed, setFailed] = useState<string[]>([]);
  const usable = (source: string | undefined): source is string =>
    source !== undefined && !failed.includes(source);
  const fail = (source: string) => () => {
    setFailed((entries) => [...entries, source]);
  };
  const parts = [
    title !== undefined && "page title",
    usable(favicon) && "icon",
    usable(image) && "image",
  ].filter((part) => part !== false);
  return (
    <figure
      aria-label="Page preview"
      className="flex shrink-0 flex-col overflow-hidden rounded-lg border border-border"
    >
      {usable(image) && (
        <img
          alt=""
          src={image}
          referrerPolicy="no-referrer"
          className="h-56 w-full bg-black object-cover"
          onError={fail(image)}
        />
      )}
      <figcaption className="flex h-11 items-center gap-2.5 bg-accent px-4 text-label">
        <span className="grid size-4.5 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-black text-muted-foreground">
          {usable(favicon) ? (
            <img
              alt=""
              src={favicon}
              referrerPolicy="no-referrer"
              className="size-full object-contain"
              onError={fail(favicon)}
            />
          ) : (
            <LinkIcon aria-hidden="true" className="size-2.5" />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
          {sourceHost(url)}
        </span>
        <span className="shrink-0 text-subtle-foreground">
          {contents(parts)}
        </span>
      </figcaption>
    </figure>
  );
};
