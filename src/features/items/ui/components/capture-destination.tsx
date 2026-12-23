import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, InboxIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { LandsIcon } from "@/components/ui/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  CollectionDestinationTree,
  collectionLineage,
  collectionPath,
  spaceColor,
} from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import type { BrowseItemSummary } from "@/features/items/schemas";
import { ItemThumbnail } from "@/features/items/ui/components/item-thumbnail";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

export const collectionColor = (
  collections: CollectionSummary[],
  entry: CollectionSummary
) => spaceColor(collectionLineage(collections, entry)[0]?.name ?? entry.name);

// A colour square and the Collection path in its Space colour.
export const CollectionPathLabel = ({
  collections,
  entry,
  className,
}: {
  collections: CollectionSummary[];
  entry: CollectionSummary | undefined;
  className?: string;
}) => {
  if (!entry) {
    return (
      <span className={cn("flex min-w-0 items-center gap-2", className)}>
        <InboxIcon aria-hidden="true" className="size-3 shrink-0" />
        <span className="truncate">Inbox</span>
      </span>
    );
  }
  const color = collectionColor(collections, entry);
  return (
    <span
      className={cn("flex min-w-0 items-center gap-2", className)}
      style={{ color }}
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-[2px]"
        style={{ backgroundColor: color }}
      />
      <span className="truncate font-mono">
        {collectionPath(collections, entry)}
      </span>
    </span>
  );
};

// Eyebrow and Title on a small card, the way gallery tiles read.
export const MiniTile = ({
  eyebrow,
  title,
  className,
}: {
  eyebrow?: string;
  title: string;
  className?: string;
}) => (
  <div
    aria-hidden="true"
    className={cn(
      "flex h-[76px] min-w-0 flex-1 basis-6 flex-col justify-end gap-px overflow-hidden rounded-sm bg-card px-2.5 py-2",
      className
    )}
  >
    {eyebrow !== undefined && (
      <span className="truncate text-[9px] leading-[11px] text-subtle-foreground">
        {eyebrow}
      </span>
    )}
    <span className="line-clamp-3 text-[11px] leading-[13px] font-bold wrap-anywhere text-foreground">
      {title}
    </span>
  </div>
);

const NeighbourTile = ({
  entry,
  preview,
}: {
  entry: BrowseItemSummary;
  preview: Parameters<typeof ItemThumbnail>[0]["preview"];
}) =>
  entry.previewAssetId !== null || (preview?.code ?? "") !== "" ? (
    <ItemThumbnail
      entry={entry}
      preview={preview}
      className="h-[76px] min-w-0 flex-1 basis-6 rounded-sm border-0"
    />
  ) : (
    <MiniTile
      eyebrow={entry.itemType ?? undefined}
      title={entry.title}
      className="border border-border"
    />
  );

// The first Items of a Collection around a highlighted tile, newest first.
export const CollectionNeighbours = ({
  collectionId,
  lead,
  exclude,
  caption,
}: {
  collectionId: string;
  lead: ReactNode;
  exclude?: string;
  caption: (count: number | undefined) => string;
}) => {
  const { data } = useQuery(
    rpcQuery.collections.listItems.queryOptions({
      input: { id: collectionId, page: 0 },
    })
  );
  const previews = new Map(data?.gallery.map((entry) => [entry.id, entry]));
  const neighbours = (data?.items ?? [])
    .filter(({ id }) => id !== exclude)
    .slice(0, 3);
  const tiles = [
    lead,
    ...neighbours.map((entry) => (
      <NeighbourTile
        key={entry.id}
        entry={entry}
        preview={previews.get(entry.id)}
      />
    )),
  ];
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile, index) => (
          // Tiles are positional: the lead first, then the newest Items.
          // oxlint-disable-next-line react/no-array-index-key
          <div key={index} className="flex min-w-0">
            {tile}
          </div>
        ))}
      </div>
      <p className="flex items-center gap-1.5 pt-0.5 text-caption tracking-normal text-subtle-foreground">
        <LandsIcon
          aria-hidden="true"
          className="size-3 shrink-0 stroke-[2.4]"
        />
        {caption(data?.overview.directItems)}
      </p>
    </div>
  );
};

const DestinationPicker = ({
  label,
  collections,
  value,
  disabled,
  trigger,
  className,
  onChange,
}: {
  label: string;
  collections: CollectionSummary[];
  value: string | null;
  disabled: boolean;
  trigger: ReactNode;
  className?: string;
  onChange: (value: string | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className={cn(
              "text-sm font-normal text-muted-foreground",
              className
            )}
          />
        }
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[min(28rem,var(--available-height))] w-80 overflow-y-auto p-3"
      >
        <CollectionDestinationTree
          label={label}
          collections={collections}
          value={value}
          root={{ label: "Inbox", hint: "No Collection", icon: InboxIcon }}
          initialParent={collections.find(({ id }) => id === value)}
          onChange={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

// Where the new Item lands: the first Membership with its newest Items, any
// further Memberships, or the Inbox when there are none.
export const CaptureDestination = ({
  collections,
  selected,
  disabled,
  ghost,
  brief = false,
  onChange,
}: {
  collections: CollectionSummary[];
  selected: string[];
  disabled: boolean;
  ghost: ReactNode;
  // Beside a save problem the caption keeps only the order (Paper 17.2).
  brief?: boolean;
  onChange: (next: string[]) => void;
}) => {
  const [primaryId, ...others] = selected;
  const primary = collections.find(({ id }) => id === primaryId);
  const byId = new Map(collections.map((entry) => [entry.id, entry]));
  const replacePrimary = (next: string | null) => {
    const rest = others.filter((id) => id !== next);
    onChange(next === null ? [] : [next, ...rest]);
  };
  return (
    <section aria-label="Where it goes" className="flex flex-col gap-3">
      <h3 className="text-caption text-subtle-foreground">Where it goes</h3>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3">
        <div className="flex h-6 items-center gap-2">
          <CollectionPathLabel
            collections={collections}
            entry={primary}
            className={cn(
              "flex-1 text-sm font-semibold [&>span:first-child]:size-3 [&>span:first-child]:rounded-[3px]",
              primary ? undefined : "text-foreground"
            )}
          />
          <DestinationPicker
            label="Destination"
            collections={collections}
            value={primary?.id ?? null}
            disabled={disabled}
            trigger={
              <>
                Change
                <ChevronDownIcon
                  aria-hidden="true"
                  className="size-3 stroke-[2.4]"
                />
              </>
            }
            className="-mr-2 gap-2"
            onChange={replacePrimary}
          />
        </div>
        {primary ? (
          <CollectionNeighbours
            collectionId={primary.id}
            lead={ghost}
            caption={(count) =>
              count === undefined || brief
                ? "Lands first · newest first"
                : `Lands first · ${count} ${count === 1 ? "Item" : "Items"}, newest first`
            }
          />
        ) : (
          <div className="flex gap-2">
            <div className="flex w-1/2">{ghost}</div>
            <p className="flex-1 self-end text-caption text-subtle-foreground">
              Not in a Collection yet. Organize it later from Inbox.
            </p>
          </div>
        )}
      </div>
      {others.length > 0 && (
        <ul aria-label="Also saves to" className="flex flex-col gap-1">
          {others.map((id) => (
            <li key={id} className="flex h-7 items-center gap-2 text-sm">
              <CollectionPathLabel
                collections={collections}
                entry={byId.get(id)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={disabled}
                aria-label={`Remove ${byId.get(id)?.name ?? "Collection"}`}
                onClick={() => {
                  onChange(selected.filter((entry) => entry !== id));
                }}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {primary && (
        <div className="-ml-2 flex">
          <DestinationPicker
            label="Add another Collection"
            collections={collections}
            value={null}
            disabled={disabled}
            trigger={
              <>
                <PlusIcon aria-hidden="true" className="size-3 stroke-[2.4]" />
                Add another Collection
              </>
            }
            className="h-5 gap-1.5 text-subtle-foreground"
            onChange={(next) => {
              if (next !== null && !selected.includes(next)) {
                onChange([...selected, next]);
              }
            }}
          />
        </div>
      )}
    </section>
  );
};
