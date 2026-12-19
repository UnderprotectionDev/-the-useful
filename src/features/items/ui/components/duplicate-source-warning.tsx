import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArchiveIcon, TriangleAlertIcon } from "lucide-react";

import { collectionPath } from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { DuplicateSourceMatch } from "@/features/items/duplicate-source";
import {
  CollectionNeighbours,
  CollectionPathLabel,
  MiniTile,
} from "@/features/items/ui/components/capture-destination";
import { bareUrl, sourceHost } from "@/features/items/ui/forms/capture-kind";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

const lifecycleNote = {
  active: { label: "Active", note: "shown in browsing and search" },
  archived: {
    label: "Archived · still searchable",
    note: "hidden from everyday browsing",
  },
};

const matchCollection = (
  collections: CollectionSummary[],
  match: DuplicateSourceMatch
) => {
  const [path] = match.collectionPaths;
  return collections.find(
    (entry) => collectionPath(collections, entry) === path
  );
};

const LifecycleBadge = ({
  lifecycle,
}: {
  lifecycle: DuplicateSourceMatch["lifecycle"];
}) => (
  <span className="flex h-[22px] shrink-0 items-center gap-[5px] rounded-full border border-border-badge px-2 text-caption text-muted-foreground">
    {lifecycle === "active" ? (
      <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
    ) : (
      <ArchiveIcon aria-hidden="true" className="size-3" />
    )}
    {lifecycle === "active" ? "Active" : "Archived"}
  </span>
);

const MatchThumbnail = ({
  match,
  className,
}: {
  match: DuplicateSourceMatch;
  className?: string;
}) => (
  <MiniTile
    eyebrow={sourceHost(match.sourceUrls[0])}
    title={match.title}
    className={cn(
      "bg-black",
      match.lifecycle === "archived" && "opacity-70",
      className
    )}
  />
);

const MatchCard = ({
  match,
  collections,
  onOpenExisting,
}: {
  match: DuplicateSourceMatch;
  collections: CollectionSummary[];
  onOpenExisting: () => void;
}) => {
  const { data: detail } = useQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: match.id } })
  );
  const collection = matchCollection(collections, match);
  const { label, note } = lifecycleNote[match.lifecycle];
  return (
    <li className="flex items-center gap-4 rounded-[10px] border border-border bg-card p-3">
      <div className="flex h-[84px] w-[132px] shrink-0">
        <MatchThumbnail
          match={match}
          className="h-[84px] px-3 py-2.5 [&>span:last-child]:text-sm/4"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2.5">
          <Link
            to="/items/$itemId"
            params={{ itemId: match.id }}
            aria-label={`Open existing ${match.title}`}
            className="min-w-0 truncate text-base font-bold text-foreground hover:underline focus-visible:focus-ring"
            onClick={onOpenExisting}
          >
            {match.title}
          </Link>
          <LifecycleBadge lifecycle={match.lifecycle} />
        </div>
        <ul className="min-w-0">
          {match.sourceUrls.map((url) => (
            <li
              key={url}
              className="truncate font-mono text-xs text-subtle-foreground"
            >
              {bareUrl(url)}
            </li>
          ))}
        </ul>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          {match.collectionPaths.length > 0 ? (
            <CollectionPathLabel
              collections={collections}
              entry={collection}
              className="min-w-0"
            />
          ) : (
            <span className="text-muted-foreground">
              {match.lifecycle === "active" ? "Inbox" : "No Collection"}
            </span>
          )}
          {match.collectionPaths.length > 1 && (
            <span className="shrink-0 text-subtle-foreground">
              +{match.collectionPaths.length - 1}
            </span>
          )}
          {detail?.itemType && (
            <span className="shrink-0 text-subtle-foreground">
              · {detail.itemType}
            </span>
          )}
        </div>
        <p className="pt-1 text-xs font-semibold text-muted-foreground">
          {label}
          <span className="font-normal text-subtle-foreground"> · {note}</span>
        </p>
      </div>
    </li>
  );
};

// The decision shown in place of a duplicate save: the existing Item(s) and
// the draft, which is kept as it is.
export const DuplicateDecision = ({
  matches,
  collections,
  onOpenExisting,
}: {
  matches: DuplicateSourceMatch[];
  collections: CollectionSummary[];
  onOpenExisting: () => void;
}) => (
  <>
    <section
      role="alert"
      aria-labelledby="duplicate-source-title"
      className="flex flex-col gap-5 rounded-lg border border-border-raised bg-background p-6"
    >
      <div className="flex items-start gap-3">
        <TriangleAlertIcon
          aria-hidden="true"
          className="mt-0.5 size-[18px] shrink-0 text-warning"
        />
        <div className="flex flex-col gap-1">
          <h3
            id="duplicate-source-title"
            className="text-title/5.5 font-bold text-foreground"
          >
            {matches.length > 1
              ? "This link is already in your library more than once"
              : "This link is already in your library"}
          </h3>
          <p className="text-body-sm text-muted-foreground">
            Open the existing Item or save your draft as a separate Item.
          </p>
        </div>
      </div>
      <ul className="flex flex-col gap-2">
        {matches.map((match) => (
          <MatchCard
            key={match.id}
            match={match}
            collections={collections}
            onOpenExisting={onOpenExisting}
          />
        ))}
      </ul>
    </section>
    <div className="flex items-center gap-3 pt-2">
      <span className="text-caption text-subtle-foreground">
        Your draft · kept as it is
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-divider" />
    </div>
  </>
);

// The aside during the decision: where the matching Item already is.
export const DuplicateAlreadyIn = ({
  match,
  collections,
  draftDestination,
}: {
  match: DuplicateSourceMatch;
  collections: CollectionSummary[];
  draftDestination: CollectionSummary | undefined;
}) => {
  const collection = matchCollection(collections, match);
  const lead = (
    <div className="flex h-[76px] min-w-0 flex-1 rounded-sm border-2 border-selected-ring p-1">
      <MatchThumbnail match={match} className="h-full px-2 py-1.5" />
    </div>
  );
  const caption = `Matching Item · ${match.lifecycle === "active" ? "Active" : "Archived"}`;
  return (
    <section aria-label="Already in" className="flex flex-col gap-3">
      <h3 className="text-caption text-subtle-foreground">Already in</h3>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3">
        <div className="flex h-6 items-center">
          {collection ? (
            <CollectionPathLabel
              collections={collections}
              entry={collection}
              className="text-sm font-semibold"
            />
          ) : (
            <span className="text-sm font-semibold text-foreground">
              {match.lifecycle === "active" ? "Inbox" : "No Collection"}
            </span>
          )}
        </div>
        {collection ? (
          <CollectionNeighbours
            collectionId={collection.id}
            lead={lead}
            exclude={match.id}
            caption={() => caption}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex w-1/2">{lead}</div>
            <p className="text-caption text-subtle-foreground">{caption}</p>
          </div>
        )}
      </div>
      <p className="flex h-5 items-center gap-2 text-sm text-subtle-foreground">
        <span className="shrink-0">Draft goes to</span>
        <CollectionPathLabel
          collections={collections}
          entry={draftDestination}
        />
      </p>
    </section>
  );
};
