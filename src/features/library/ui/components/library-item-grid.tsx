import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import type { CSSProperties } from "react";

import { Card } from "@/components/ui/card";
import { collectionLineage, spaceColor } from "@/features/collections/public";
import type {
  CollectionSummary,
  MembershipReference,
} from "@/features/collections/schemas";
import {
  HighlightedCode,
  savedLink,
  SavedLinkFace,
} from "@/features/items/public";
import type {
  BrowseItemSummary,
  GalleryItemPreview,
} from "@/features/items/schemas";

type LibraryItem = BrowseItemSummary & { memberships?: MembershipReference[] };
const relativeTime = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
  style: "narrow",
});
const date = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const ItemTime = ({ createdAt, asOf }: { createdAt: string; asOf: string }) => {
  const created = new Date(createdAt);
  const minutes = Math.floor((Date.parse(asOf) - created.getTime()) / 60_000);
  const hours = Math.floor(minutes / 60);
  let label = date.format(created);
  if (minutes >= 0 && minutes < 60) {
    label = relativeTime.format(-minutes, "minute");
  } else if (hours >= 0 && hours < 24) {
    label = relativeTime.format(-hours, "hour");
  } else if (hours >= 24 && hours < 168) {
    label = relativeTime.format(-Math.floor(hours / 24), "day");
  }
  return <time dateTime={createdAt}>{label}</time>;
};

const ItemPreview = ({
  entry,
  preview,
}: {
  entry: LibraryItem;
  preview?: GalleryItemPreview;
}) => {
  if (entry.previewAssetId !== null) {
    return (
      <img
        className="size-full object-cover"
        alt=""
        loading="lazy"
        src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
      />
    );
  }
  if (preview?.code !== undefined && preview.code !== null) {
    return (
      <HighlightedCode
        text={preview.code}
        language={preview.language ?? ""}
        label={entry.title}
        preview
        className="m-5 h-[calc(100%-2.5rem)] scrollbar-none overflow-hidden border-0 text-caption"
      />
    );
  }
  const link = savedLink(preview);
  if (link) {
    return <SavedLinkFace link={link} />;
  }
  const excerpt = preview?.excerpt ?? entry.description ?? "";
  return (
    <div className="flex h-full flex-col justify-center gap-2 px-5 py-3 text-body-sm">
      {excerpt === "" ? (
        <FileText
          aria-hidden="true"
          className="mx-auto size-6 text-muted-foreground"
        />
      ) : (
        <>
          <div className="truncate font-semibold">
            {preview?.heading ?? entry.title}
          </div>
          <p className="line-clamp-3 text-muted-foreground">{excerpt}</p>
        </>
      )}
    </div>
  );
};

export const LibraryItemGrid = ({
  entries,
  gallery,
  collections,
  empty,
  asOf,
}: {
  entries: LibraryItem[];
  gallery: Map<string, GalleryItemPreview>;
  collections: CollectionSummary[];
  empty: string;
  asOf: string;
}) => {
  if (entries.length === 0) {
    return (
      <p className="rounded-xl bg-card px-5 py-6 text-body-sm text-muted-foreground">
        {empty}
      </p>
    );
  }
  const byId = new Map(collections.map((entry) => [entry.id, entry]));
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3 xl:grid-cols-5">
      {entries.map((entry) => {
        const preview = gallery.get(entry.id);
        const membership = entry.memberships?.[0];
        const target = membership
          ? byId.get(membership.collectionId)
          : undefined;
        const root = target
          ? collectionLineage(collections, target)[0]
          : undefined;
        const ink: CSSProperties & { "--space-ink": string } = {
          "--space-ink": spaceColor(root?.name ?? ""),
        };
        const host = URL.parse(preview?.url ?? "")?.hostname.replace(
          /^www\./u,
          ""
        );
        return (
          <li key={entry.id} className="min-w-0">
            <Link
              to="/items/$itemId"
              params={{ itemId: entry.id }}
              className="group block rounded-xl outline-none focus-visible:focus-ring"
            >
              <Card
                aria-hidden="true"
                className="aspect-[5/3] gap-0 rounded-xl py-0 ring-0 group-hover:bg-highlight"
              >
                <ItemPreview entry={entry} preview={preview} />
              </Card>
              <span className="mt-2.5 line-clamp-2 text-body-sm leading-[17px] font-semibold wrap-anywhere group-hover:underline sm:line-clamp-1">
                {entry.title}
              </span>
            </Link>
            {membership ? (
              <Link
                to="/collections/$collectionId"
                params={{ collectionId: membership.collectionId }}
                aria-label={`Open Collection ${membership.path}`}
                style={ink}
                className="-mt-px -mb-1 block truncate rounded-xs py-1 text-[12px] leading-4 text-(--space-ink) outline-none hover:underline focus-visible:focus-ring"
              >
                <span
                  aria-hidden="true"
                  className="mr-1.5 inline-block size-2 rounded-[2px] bg-(--space-ink)"
                />
                {membership.path}
              </Link>
            ) : (
              <p className="mt-[3px] truncate text-[12px] leading-4 text-muted-foreground">
                {entry.itemType ?? "Item"}
                {host !== undefined && ` · ${host}`} ·{" "}
                <ItemTime createdAt={entry.createdAt} asOf={asOf} />
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
};
