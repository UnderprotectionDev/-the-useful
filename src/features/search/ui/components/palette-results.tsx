import {
  BookOpen,
  FileText,
  Folder,
  ListChecks,
  Package,
  Pin,
} from "lucide-react";

import { CommandGroup, CommandItem } from "@/components/ui/command";
import { ItemPath, SpaceSwatch } from "@/features/items/public";
import type { SearchResult } from "@/features/search/schemas";
import { searchPattern } from "@/lib/search-terms";
import { cn } from "@/lib/utils";

import { SearchMark } from "./search-mark";
import { moreSuccessors } from "./search-presentation";

type Item = Pick<
  SearchResult["items"][number],
  "id" | "title" | "itemType" | "memberships" | "tags"
> &
  // Recently added Items come without them.
  Partial<
    Pick<SearchResult["items"][number], "supersededBy" | "supersededByCount">
  >;
type Collection = SearchResult["collections"][number];

const itemKinds = {
  Reference: { Icon: BookOpen, style: "bg-space-orchid" },
  Recipe: { Icon: ListChecks, style: "bg-space-cornflower" },
  "Reusable Part": { Icon: Package, style: "bg-space-cornflower" },
  Principle: { Icon: Pin, style: "bg-space-orchid" },
  Note: { Icon: FileText, style: "bg-space-moss" },
};

export const PalettePath = ({ path }: { path: string }) => (
  <span className="inline-flex min-w-0 items-center gap-1.5">
    <SpaceSwatch path={path} />
    <ItemPath path={path} className="truncate" />
  </span>
);

const rowClass = "min-h-[52px] items-start px-3 py-2 [&>svg:last-child]:hidden";

const ResultIcon = ({
  itemType,
}: {
  itemType: Item["itemType"] | "Collection";
}) => {
  const { Icon, style } =
    itemType === "Collection"
      ? { Icon: Folder, style: "bg-space-orchid" }
      : itemKinds[itemType ?? "Note"];
  return (
    <span
      className={cn(
        "mt-px grid size-4 shrink-0 place-items-center rounded-xs text-space-foreground",
        style
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
    </span>
  );
};

const resultContext = (
  query: string,
  preview: NonNullable<SearchResult["gallery"]>[number] | undefined,
  tags: string[] | undefined
) => {
  if (query === "") {
    return null;
  }
  const pattern = searchPattern(query);
  const tag = tags?.find((value) => pattern.test(value));
  const filenames = [preview?.filename ?? "", ...(preview?.files ?? [])];
  const file = filenames.find((value) => pattern.test(value));
  const source = preview?.url ?? "";
  const code = preview?.code?.split("\n").find((line) => pattern.test(line));
  if (file !== undefined) {
    return `File ${file}`;
  }
  if (pattern.test(source)) {
    return `Source ${URL.parse(source)?.pathname ?? source}`;
  }
  if (tag !== undefined) {
    return `Tag #${tag}`;
  }
  if (code !== undefined) {
    return `Code ${code.trim()}`;
  }
  return null;
};

export const PaletteItemResults = ({
  items,
  heading,
  query,
  onOpen,
  gallery,
}: {
  items: Item[];
  heading: string;
  query: string;
  onOpen: (id: string) => void;
  gallery?: SearchResult["gallery"];
}) =>
  items.length > 0 && (
    <CommandGroup heading={heading}>
      {items.map((entry) => {
        const { id, title, itemType, memberships, tags } = entry;
        const path = memberships[0]?.path;
        const successor = entry.supersededBy?.[0];
        const preview = gallery?.find((candidate) => candidate.id === id);
        const match = resultContext(query, preview, tags);
        return (
          <CommandItem
            key={id}
            value={`item:${id}`}
            className={rowClass}
            onSelect={() => {
              onOpen(id);
            }}
          >
            <ResultIcon itemType={itemType} />
            <span className="min-w-0 flex-1">
              <span className="block truncate leading-[18px] font-semibold">
                <SearchMark text={title} query={query} />
              </span>
              <span className="flex min-w-0 items-center gap-1 leading-[18px] text-muted-foreground">
                <span className="shrink-0">{itemType ?? "Item"}</span>
                {match !== null && (
                  <span className="min-w-0 truncate">
                    · <SearchMark text={match} query={query} />
                  </span>
                )}
                <span aria-hidden="true">·</span>
                {path === undefined ? "Inbox" : <PalettePath path={path} />}
                {memberships.length > 1 && (
                  <span className="shrink-0 rounded-xs bg-highlight px-1 text-caption">
                    +{memberships.length - 1}
                  </span>
                )}
              </span>
              {successor && (
                <span className="flex min-w-0 leading-[18px] text-muted-foreground">
                  <span className="truncate">
                    Superseded by {successor.title}
                  </span>
                  <span className="shrink-0 whitespace-pre">
                    {moreSuccessors(entry.supersededByCount ?? 0)}
                  </span>
                </span>
              )}
            </span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );

export const PaletteCollectionResults = ({
  collections,
  query,
  onOpen,
}: {
  collections: Collection[];
  query: string;
  onOpen: (id: string) => void;
}) =>
  collections.length > 0 && (
    <CommandGroup heading="Collections">
      {collections.map(({ collectionId, path, name, itemCount }) => (
        <CommandItem
          key={collectionId}
          value={`collection:${collectionId}`}
          className={rowClass}
          onSelect={() => {
            onOpen(collectionId);
          }}
        >
          <ResultIcon itemType="Collection" />
          <span className="min-w-0 flex-1">
            <span className="block truncate leading-[18px] font-semibold">
              <SearchMark text={name} query={query} />
            </span>
            <span className="flex min-w-0 items-center gap-1 leading-[18px] text-muted-foreground">
              Collection · <PalettePath path={path} />
              {itemCount !== undefined && (
                <span className="shrink-0">
                  · {itemCount} {itemCount === 1 ? "Item" : "Items"}
                </span>
              )}
            </span>
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
