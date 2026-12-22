import { ORPCError } from "@orpc/client";
import { noop, useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Ellipsis,
  Eye,
  FolderPlus,
  Link2,
  SquareArrowOutUpRight,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { RefObject } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { toast } from "@/components/ui/toast";
import { useItemActions } from "@/features/collections/hooks/use-item-actions";
import type { CollectionSummary } from "@/features/collections/schemas";
import { CollectionPicker } from "@/features/collections/ui/components/collection-picker";
import { ItemMoveIcon } from "@/features/collections/ui/components/item-selection-bar";
import { rpcQuery } from "@/lib/orpc/query";
import { useInvalidateLibrary } from "@/lib/orpc/use-invalidate-library";

const itemClass = "h-[34px] min-h-0 gap-2.5 rounded-md px-2.5";

const copyLink = async (id: string) => {
  try {
    await navigator.clipboard.writeText(
      new URL(`/items/${id}`, window.location.origin).href
    );
    toast.add({ title: "Link copied", type: "success" });
  } catch {
    toast.add({ title: "Unable to copy link", type: "error" });
  }
};

const membershipError = (error: unknown) => {
  toast.add({
    title:
      error instanceof ORPCError && error.code === "NOT_FOUND"
        ? error.message
        : "Unable to change Membership. Try again.",
    type: "error",
  });
};

// Add to Collection for one Item: checked rows are its current Memberships;
// choosing a row adds or removes that Membership.
const MembershipPicker = ({
  itemId,
  collections,
  currentId,
  onLeave,
}: {
  itemId: string;
  collections: CollectionSummary[];
  currentId: string;
  onLeave: () => void;
}) => {
  const invalidate = useInvalidateLibrary();
  const detail = useQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: itemId } })
  );
  const add = useMutation(
    rpcQuery.collections.addMembership.mutationOptions({
      onSuccess: async () => {
        await invalidate();
      },
      onError: membershipError,
    })
  );
  const remove = useMutation(
    rpcQuery.collections.removeMembership.mutationOptions({
      onSuccess: async (_, { collectionId }) => {
        if (collectionId === currentId) {
          onLeave();
        }
        await invalidate();
      },
      onError: membershipError,
    })
  );
  if (detail.isPending) {
    return (
      <output className="block p-3 text-caption text-muted-foreground">
        Loading Memberships…
      </output>
    );
  }
  if (detail.isError) {
    return (
      <p role="alert" className="p-3 text-caption text-muted-foreground">
        Unable to load Memberships.
      </p>
    );
  }
  const memberships = new Set(
    detail.data.memberships.map(({ collectionId }) => collectionId)
  );
  return (
    <CollectionPicker
      label="Add to Collection"
      collections={collections}
      currentId={currentId}
      memberships={memberships}
      disabled={add.isPending || remove.isPending || detail.isFetching}
      onSelect={(target) => {
        const input = { itemId, collectionId: target.id };
        if (memberships.has(target.id)) {
          remove.mutate(input);
        } else {
          add.mutate(input);
        }
      }}
    />
  );
};

type Picker = "move" | "add";

// The Item's action menu, from its … button or a right click on the card.
export const ItemMenu = ({
  item,
  current,
  collections,
  page,
  anchor,
  open,
  onOpenChange,
  onLeave,
}: {
  item: { id: string; title: string };
  current: CollectionSummary;
  collections: CollectionSummary[];
  page: number | undefined;
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Runs once the Item is no longer in the current Collection.
  onLeave: () => void;
}) => {
  const navigate = useNavigate();
  const actions = useItemActions();
  const [picker, setPicker] = useState<Picker | null>(null);
  const openPicker = (name: Picker) => () => {
    // Let the menu close and return focus before the picker takes it.
    requestAnimationFrame(() => {
      setPicker(name);
    });
  };
  return (
    <>
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${item.title}`}
              className="relative z-10 bg-popover/80 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100"
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-[236px] rounded-[14px] p-1.5 font-mono"
        >
          <DropdownMenuItem
            className={itemClass}
            onClick={() => {
              navigate({
                to: ".",
                search: (previous) => ({ ...previous, item: item.id }),
                resetScroll: false,
              }).catch(noop);
            }}
          >
            <Eye aria-hidden="true" />
            Open
          </DropdownMenuItem>
          <DropdownMenuItem
            className={itemClass}
            render={
              <Link
                to="/items/$itemId"
                params={{ itemId: item.id }}
                search={{ from: current.id, fromPage: page }}
              />
            }
          >
            <SquareArrowOutUpRight aria-hidden="true" />
            Open as page
          </DropdownMenuItem>
          <DropdownMenuSeparator className="mx-1.5" />
          <DropdownMenuItem className={itemClass} onClick={openPicker("move")}>
            <ItemMoveIcon className="size-3.5" />
            Move to…
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} onClick={openPicker("add")}>
            <FolderPlus aria-hidden="true" />
            Add to Collection…
          </DropdownMenuItem>
          <DropdownMenuItem
            className={itemClass}
            onClick={() => {
              void copyLink(item.id);
            }}
          >
            <Link2 aria-hidden="true" />
            Copy link
          </DropdownMenuItem>
          <DropdownMenuSeparator className="mx-1.5" />
          <DropdownMenuItem
            variant="destructive"
            className={itemClass}
            onClick={() => {
              void actions.trash([item.id]).then((ok) => {
                if (ok) {
                  onLeave();
                }
                return ok;
              });
            }}
          >
            <Trash2 aria-hidden="true" />
            Move to Trash
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Popover
        open={picker !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPicker(null);
          }
        }}
      >
        <PopoverContent
          aria-label={picker === "move" ? "Move to" : "Add to Collection"}
          anchor={anchor}
          align="end"
          side="bottom"
          className="w-[300px] gap-0 rounded-[14px] border border-border-raised p-0 font-mono"
        >
          {picker === "move" && (
            <CollectionPicker
              label="Move to"
              collections={collections}
              currentId={current.id}
              disabled={actions.pending}
              onSelect={(target) => {
                void actions
                  .move(
                    {
                      itemIds: [item.id],
                      fromCollectionId: current.id,
                      toCollectionId: target.id,
                    },
                    target.name
                  )
                  .then((ok) => {
                    if (ok) {
                      setPicker(null);
                      onLeave();
                    }
                    return ok;
                  });
              }}
            />
          )}
          {picker === "add" && (
            <MembershipPicker
              itemId={item.id}
              collections={collections}
              currentId={current.id}
              onLeave={onLeave}
            />
          )}
        </PopoverContent>
      </Popover>
    </>
  );
};
