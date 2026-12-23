import { Link, useHydrated } from "@tanstack/react-router";
import {
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  FolderPlus,
  Link2,
  Move,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from "lucide-react";
import type { CSSProperties, RefObject } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { collectionLineage } from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { useCollectionPin } from "@/features/collections/ui/components/collection-pin";
import { openPageInBackground } from "@/features/library/public";

export type CollectionAction =
  | "space"
  | "create"
  | "rename"
  | "move"
  | "guidance"
  | "package"
  | "delete";

const itemClass = "h-[34px] min-h-0 gap-2.5 rounded-md px-2.5";

const copyLink = async (id: string) => {
  try {
    await navigator.clipboard.writeText(
      new URL(`/collections/${id}`, window.location.origin).href
    );
    toast.add({ title: "Link copied", type: "success" });
  } catch {
    toast.add({ title: "Unable to copy link", type: "error" });
  }
};

const plural = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`;

const PathSummary = ({
  collections,
  entry,
  counts,
}: {
  collections: CollectionSummary[];
  entry: CollectionSummary;
  counts?: { items: number; collections: number };
}) => {
  const [space, ...rest] = collectionLineage(collections, entry);
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(space?.name ?? ""),
  };
  return (
    <div
      className="flex max-w-60 flex-col gap-0.5 px-2.5 py-1.5 text-caption text-subtle-foreground"
      style={ink}
    >
      <p className="wrap-anywhere">
        <span className="text-(--space-ink)">{space?.name}</span>
        {rest.map(({ id, name }) => (
          <span key={id}> / {name}</span>
        ))}
      </p>
      {counts && (
        <p>
          {plural(counts.items, "Item")} ·{" "}
          {plural(counts.collections, "Collection")}
        </p>
      )}
    </div>
  );
};

export const CollectionMenu = ({
  entry,
  collections,
  counts,
  disabled,
  trigger,
  onAction,
  isChild = false,
}: {
  entry: CollectionSummary;
  collections: CollectionSummary[];
  counts?: { items: number; collections: number };
  disabled: boolean;
  trigger?: RefObject<HTMLButtonElement | null>;
  onAction: (action: CollectionAction) => void;
  isChild?: boolean;
}) => {
  const hydrated = useHydrated();
  const pin = useCollectionPin(entry.id);
  let pinLabel = pin.pinned ? "Unpin tab" : "Pin as tab";
  if (pin.isError) {
    pinLabel = "Reload pins";
  }
  const action = (name: CollectionAction) => () => {
    onAction(name);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={trigger}
            variant={isChild ? "ghost" : "outline"}
            size={isChild ? "icon-sm" : "icon"}
            aria-label={
              isChild ? `Actions for ${entry.name}` : "Collection actions"
            }
            disabled={!hydrated || disabled}
            className={
              isChild
                ? "relative z-10 bg-popover/80 opacity-0 group-focus-within/child:opacity-100 group-hover/child:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100"
                : "h-8 w-9 border-border"
            }
          />
        }
      >
        <Ellipsis aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[248px] rounded-[14px] p-1.5"
      >
        {isChild && (
          <>
            <DropdownMenuItem
              className={itemClass}
              render={
                <Link
                  to="/collections/$collectionId"
                  params={{ collectionId: entry.id }}
                />
              }
            >
              <ExternalLink aria-hidden="true" />
              Open
            </DropdownMenuItem>
            <DropdownMenuItem
              className={itemClass}
              onClick={() => {
                openPageInBackground(entry.id);
                toast.add({ title: `Opened ${entry.name} in a new tab` });
              }}
            >
              <Copy aria-hidden="true" />
              Open in new tab
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem
          className={itemClass}
          disabled={pin.disabled}
          onClick={() => {
            pin.toggle();
          }}
        >
          <Pin aria-hidden="true" />
          {pinLabel}
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-1.5" />
        <DropdownMenuItem className={itemClass} onClick={action("create")}>
          <FolderPlus aria-hidden="true" />
          New Collection inside
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass} onClick={action("rename")}>
          <Pencil aria-hidden="true" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass} onClick={action("move")}>
          <Move aria-hidden="true" />
          Move to
        </DropdownMenuItem>
        <DropdownMenuItem
          className={itemClass}
          onClick={() => {
            void copyLink(entry.id);
          }}
        >
          <Link2 aria-hidden="true" />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass} onClick={action("guidance")}>
          <NotebookPen aria-hidden="true" />
          Collection guidance
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass} onClick={action("package")}>
          <Download aria-hidden="true" />
          Download package
        </DropdownMenuItem>
        {!isChild && (
          <DropdownMenuItem className={itemClass} onClick={action("space")}>
            <Plus aria-hidden="true" />
            New Space
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="mx-1.5" />
        <DropdownMenuItem
          variant="destructive"
          className={itemClass}
          onClick={action("delete")}
        >
          <Trash2 aria-hidden="true" />
          Delete Collection
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-1.5" />
        <PathSummary collections={collections} entry={entry} counts={counts} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
