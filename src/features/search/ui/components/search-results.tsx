import { noop } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Circle,
  CircleDot,
  FileCode,
  FileText,
  Quote,
  Search,
  Square,
} from "lucide-react";
import { useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HighlightedCode, ItemActionsMenu } from "@/features/items/public";
import { stanceLabels, validityLabels } from "@/features/items/schemas";
import type { GalleryItemPreview } from "@/features/items/schemas";
import type { SearchResult, WebSearchInput } from "@/features/search/schemas";
import { cn } from "@/lib/utils";

import { SearchPath } from "./search-collection-tree";
import { SearchMark as Mark } from "./search-mark";
import {
  lifecycleIcons,
  moreSuccessors,
  validityIcons,
} from "./search-presentation";

const gridClass =
  "grid grid-cols-1 items-start gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3";
const previewClass =
  "relative flex aspect-[420/232] flex-col gap-0 overflow-hidden rounded-md py-0 ring-0";
const cardLink =
  "block min-w-0 rounded-md outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:focus-ring";
const metadata =
  "mt-1.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-body-sm leading-label text-muted-foreground";
type Entry = SearchResult["items"][number];
type Collection = SearchResult["collections"][number];

const ItemPreview = ({
  entry,
  preview,
  query,
}: {
  entry: Entry;
  preview?: GalleryItemPreview;
  query: string;
}) => {
  const url = URL.parse(preview?.url ?? "");
  let source = "";
  if (url) {
    source = `${url.hostname}${url.pathname === "/" ? "" : url.pathname}`;
  }
  if (entry.previewAssetId !== null) {
    return (
      <Card className={previewClass} aria-hidden="true">
        <img
          className="min-h-0 w-full flex-1 object-cover"
          alt=""
          loading="lazy"
          src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
        />
        {source && (
          <p className="shrink-0 truncate bg-sidebar px-3 py-2 text-body-sm">
            <span className="mr-3 text-subtle-foreground">Source</span>
            <Mark text={source} query={query} />
          </p>
        )}
      </Card>
    );
  }
  if (preview && preview.code !== null) {
    return (
      <CodePreview
        entry={entry}
        preview={preview}
        code={preview.code}
        query={query}
      />
    );
  }
  return <TextPreview entry={entry} source={source} query={query} />;
};

const CodePreview = ({
  entry,
  preview,
  code,
  query,
}: {
  entry: Entry;
  preview: GalleryItemPreview;
  code: string;
  query: string;
}) => {
  const recipe = entry.itemType === "Recipe";
  return (
    <Card
      className={cn(previewClass, recipe ? "p-3" : "bg-code")}
      aria-hidden="true"
    >
      {recipe ? (
        <p className="mb-3 line-clamp-3 px-2 pt-1 text-body-sm whitespace-pre-line">
          <Mark text={entry.previewText ?? preview.excerpt} query={query} />
        </p>
      ) : (
        <p className="flex min-h-10 shrink-0 items-center gap-2 truncate border-b border-divider px-3 text-body-sm">
          <FileCode aria-hidden="true" className="size-3.5" />
          <Mark text={preview.filename ?? "Code"} query={query} />
        </p>
      )}
      <HighlightedCode
        preview
        lineNumbers
        maxLines={recipe ? 5 : 8}
        text={code}
        language={preview.language ?? ""}
        label={entry.title}
        className={cn(
          "min-h-0 flex-1 overflow-hidden rounded-sm border-0 bg-code px-2 py-2 text-mono",
          !recipe && "rounded-none"
        )}
      />
    </Card>
  );
};

const TextPreview = ({
  entry,
  source,
  query,
}: {
  entry: Entry;
  source: string;
  query: string;
}) => {
  const text =
    entry.summary === "" ? (entry.description ?? source) : entry.summary;
  const principle = entry.itemType === "Principle";
  return (
    <Card
      className={cn(
        previewClass,
        principle ? "justify-center p-7" : "justify-between p-5"
      )}
      aria-hidden="true"
    >
      {principle && (
        <Quote
          aria-hidden="true"
          className="mb-3 size-4 text-subtle-foreground"
        />
      )}
      {text ? (
        <p
          className={cn(
            "line-clamp-6 wrap-anywhere",
            principle ? "max-w-70 text-title font-semibold" : "text-body-sm"
          )}
        >
          <Mark text={text} query={query} />
        </p>
      ) : (
        <FileText
          aria-hidden="true"
          className="m-auto size-6 text-subtle-foreground"
        />
      )}
      {!principle && entry.tags !== undefined && entry.tags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1 overflow-hidden">
          {entry.tags.slice(0, 3).map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              className="max-w-full truncate rounded-sm border-transparent bg-accent font-normal text-muted-foreground"
            >
              <span className="truncate">
                #<Mark text={tag} query={query} />
              </span>
            </Badge>
          ))}
        </div>
      ) : null}
    </Card>
  );
};

const Status = ({ entry, history }: { entry: Entry; history: boolean }) => {
  const Lifecycle = lifecycleIcons[entry.lifecycle];
  const Validity = validityIcons[entry.validity];
  const Maturity = entry.maturity === "reviewed" ? CircleDot : Circle;
  return (
    <p className={metadata}>
      {entry.stance !== "unspecified" && (
        <>
          <Badge
            variant="ghost"
            className="h-[18px] border border-foreground px-1.5 text-caption"
          >
            {stanceLabels[entry.stance]}
          </Badge>
          <span aria-hidden="true">·</span>
        </>
      )}
      {(history || entry.lifecycle === "archived") && (
        <>
          <span className="inline-flex items-center gap-1.5">
            <Lifecycle aria-hidden="true" className="size-3" />
            {entry.lifecycle === "archived" ? "Archived" : "Active"}
          </span>
          <span aria-hidden="true">·</span>
        </>
      )}
      <span className="inline-flex items-center gap-1.5">
        <Maturity
          aria-hidden="true"
          className={cn(
            "size-3",
            entry.maturity === "raw" && "size-2 fill-current"
          )}
        />
        {entry.maturity === "raw" ? "Raw" : "Reviewed"}
      </span>
      {entry.validity !== "unspecified" && (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Validity
              aria-hidden="true"
              className={cn(
                "size-3",
                entry.validity === "verified" && "text-success",
                entry.validity === "needs-reverification" && "text-warning"
              )}
            />
            {validityLabels[entry.validity]}
          </span>
        </>
      )}
      {entry.origin !== "user" && (
        <>
          <span aria-hidden="true">·</span>
          {entry.origin.slice(entry.origin.indexOf(":") + 1)}
        </>
      )}
    </p>
  );
};

const ItemCard = ({
  entry,
  preview,
  input,
}: {
  entry: Entry;
  preview?: GalleryItemPreview;
  input: WebSearchInput;
}) => {
  const ordered =
    input.collectionId === undefined
      ? entry.memberships
      : [
          ...entry.memberships.filter(
            ({ collectionId }) => collectionId === input.collectionId
          ),
          ...entry.memberships.filter(
            ({ collectionId }) => collectionId !== input.collectionId
          ),
        ];
  const [first, ...remaining] = ordered;
  const description = entry.description ?? entry.summary;
  const [successor] = entry.supersededBy;
  const successorId = useId();
  const navigate = useNavigate();
  const card = useRef<HTMLLIElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const open = {
    to: "/search" as const,
    search: (previous: Record<string, unknown>) => ({
      ...previous,
      searchItem: entry.id,
    }),
    state: { searchItemFromResults: true },
    resetScroll: false,
  };
  return (
    <li ref={card} className="group relative min-w-0">
      <Link
        {...open}
        data-item-card={entry.id}
        aria-describedby={successor && successorId}
        className={cardLink}
        onContextMenu={(event) => {
          event.preventDefault();
          setMenuOpen(true);
        }}
      >
        <ItemPreview entry={entry} preview={preview} query={input.query} />
        <h2 className="mt-1.5 text-title font-semibold wrap-anywhere group-hover:underline">
          <Mark text={entry.title} query={input.query} />
        </h2>
      </Link>
      {description !== "" && (
        <p className="mt-1.5 line-clamp-2 text-body-sm wrap-anywhere text-muted-foreground">
          <Mark text={description} query={input.query} />
        </p>
      )}
      <div className={metadata}>
        {entry.itemType ?? "Item"} <span aria-hidden="true">·</span>
        {first ? (
          <span className="flex min-w-0 items-baseline gap-2">
            <SearchPath path={first.path} />
            {remaining.length > 0 && (
              <Badge
                variant="secondary"
                className="h-[18px] rounded-xs border-transparent bg-accent px-1.5 font-normal"
                title={remaining.map(({ path }) => path).join("\n")}
                aria-label={`${remaining.length} more Collections`}
              >
                +{remaining.length}
              </Badge>
            )}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-subtle-foreground">
            <Square aria-hidden="true" className="size-2.5" />
            {entry.lifecycle === "active"
              ? "No Collections · in Inbox"
              : "No Collections"}
          </span>
        )}
      </div>
      <Status
        entry={entry}
        history={input.includeArchived || input.includeDeprecated}
      />
      {successor && (
        <p
          id={successorId}
          className="mt-1.5 text-body-sm leading-label wrap-anywhere text-muted-foreground"
        >
          Superseded by {successor.title}
          {moreSuccessors(entry.supersededByCount)}
        </p>
      )}
      <div className="absolute top-2 right-2 z-10">
        <ItemActionsMenu
          item={entry}
          anchor={card}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          overlay
          onOpen={() => {
            navigate(open).catch(noop);
          }}
        />
      </div>
    </li>
  );
};

const folderPositions = [
  "left-[7%] -rotate-4",
  "left-[34%] rotate-1",
  "left-[62%] rotate-5",
];

const CollectionCard = ({
  entry,
  input,
}: {
  entry: Collection;
  input: WebSearchInput;
}) => (
  <li className="min-w-0">
    <div className="group relative">
      <Link
        to="/collections/$collectionId"
        params={{ collectionId: entry.collectionId }}
        className={cardLink}
      >
        <Card className={cn(previewClass, "bg-transparent")}>
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 h-8 w-[35%] rounded-t-md bg-card"
          />
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-5 bottom-0 rounded-md bg-card"
          />
          {entry.previewAssetIds?.map((id, index) => (
            <img
              key={id}
              alt=""
              loading="lazy"
              src={`/api/assets/${id}?view=thumbnail`}
              className={cn(
                "absolute top-[13%] h-[48%] w-[31%] rounded-sm object-cover shadow-md",
                folderPositions[index]
              )}
            />
          ))}
          <div className="absolute inset-x-0 top-[45%] bottom-0 flex flex-col justify-end rounded-md bg-accent px-6 pb-5 shadow-menu inset-ring-1 inset-ring-border-raised group-hover:bg-selection">
            <h2 className="line-clamp-2 text-title font-semibold wrap-anywhere group-hover:underline">
              <Mark text={entry.name} query={input.query} />
            </h2>
            {entry.itemCount !== undefined && (
              <p
                aria-hidden="true"
                className="text-body-sm text-subtle-foreground"
              >
                {entry.itemCount} {entry.itemCount === 1 ? "Item" : "Items"}
              </p>
            )}
          </div>
        </Card>
      </Link>
      {entry.matchingItems !== undefined && (
        <p className={metadata}>
          {entry.matchingItems} matching{" "}
          {entry.matchingItems === 1 ? "Item" : "Items"}
        </p>
      )}
      <p className={metadata}>
        Collection <span aria-hidden="true">·</span>{" "}
        <SearchPath path={entry.path} />
      </p>
    </div>
    <Link
      to="/search"
      search={(previous) => ({
        ...previous,
        collectionId: entry.collectionId,
        collectionFilter: undefined,
        directOnly: false,
        resultType: undefined,
        page: 0,
      })}
      className={cn(
        buttonVariants({ variant: "outline" }),
        "mt-3 max-w-full gap-2 font-normal inset-ring-border"
      )}
    >
      <Search aria-hidden="true" className="size-3.5" />
      <span className="truncate">Search in this Collection</span>
    </Link>
  </li>
);

export const SearchResults = ({
  data,
  input,
}: {
  data: SearchResult;
  input: WebSearchInput;
}) => {
  const gallery = new Map(data.gallery?.map((entry) => [entry.id, entry]));
  return (
    <ul aria-label="Search results" className={gridClass}>
      {data.items.map((entry) => (
        <ItemCard
          key={entry.id}
          entry={entry}
          input={input}
          preview={gallery.get(entry.id)}
        />
      ))}
      {data.collections.map((entry) => (
        <CollectionCard key={entry.collectionId} entry={entry} input={input} />
      ))}
    </ul>
  );
};

export const SearchSkeleton = () => (
  <div aria-hidden="true" className={gridClass}>
    {["a", "b", "c", "d", "e", "f"].map((key) => (
      <div className="space-y-2.5" key={key}>
        <Skeleton className={previewClass} />
        <Skeleton className="h-[18px] w-1/2 rounded-xs bg-selection" />
        <Skeleton className="h-2.5 w-4/5 rounded-xs" />
        <Skeleton className="h-2.5 w-3/5 rounded-xs" />
      </div>
    ))}
  </div>
);
