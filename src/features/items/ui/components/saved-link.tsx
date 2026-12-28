import { LinkDraftIcon } from "@/components/ui/icons";
import type { GalleryItemPreview } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

// An Item that holds a saved link and no text of its own: its site and the
// place on it stand in for a preview, because the page itself isn't stored.
export const savedLink = (preview: GalleryItemPreview | undefined) => {
  if (
    !preview ||
    preview.code !== null ||
    preview.opening.length > 0 ||
    preview.excerpt !== ""
  ) {
    return null;
  }
  const url = URL.parse(preview.url ?? "");
  return (
    url && {
      host: url.hostname.replace(/^www\./u, ""),
      path: url.pathname.replace(/\/$/u, ""),
    }
  );
};

export const SavedLinkFace = ({
  link,
  small = false,
  className,
  iconClassName,
}: {
  link: NonNullable<ReturnType<typeof savedLink>>;
  small?: boolean;
  className?: string;
  iconClassName?: string;
}) => (
  <div
    aria-hidden="true"
    className={cn(
      "flex size-full min-w-0 flex-col justify-center",
      small ? "gap-1 px-2 py-1.5" : "gap-2 px-5 py-3",
      className
    )}
  >
    <LinkDraftIcon
      className={cn(
        "shrink-0 text-muted-foreground",
        small ? "size-3 stroke-[2.4]" : "size-5",
        iconClassName
      )}
    />
    <span
      className={cn(
        "font-semibold text-foreground",
        small
          ? "line-clamp-2 text-[9.5px] leading-3 wrap-anywhere"
          : "truncate text-body-sm"
      )}
    >
      {link.host}
    </span>
    {link.path !== "" && (
      <span
        className={cn(
          "text-muted-foreground",
          small
            ? "truncate text-[8.5px] leading-2.5"
            : "line-clamp-2 text-label wrap-anywhere"
        )}
      >
        {link.path}
      </span>
    )}
  </div>
);
