import { noop } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { RefObject } from "react";

import { keepPageFocus } from "@/components/layout/route-focus";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { useItemActions } from "@/features/collections/hooks/use-item-actions";
import type { CollectionSummary } from "@/features/collections/schemas";
import { CollectionPicker } from "@/features/collections/ui/components/collection-picker";
import { ItemMoveIcon } from "@/features/collections/ui/components/item-selection-bar";
import { ItemActionsMenu } from "@/features/items/public";

// The shared Item menu plus Move to…, from the card's … button or a right
// click on the card.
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
  const [moving, setMoving] = useState(false);
  const leave = () => {
    onLeave();
    keepPageFocus(undefined, anchor.current);
  };
  return (
    <>
      <ItemActionsMenu
        item={item}
        anchor={anchor}
        open={open}
        onOpenChange={onOpenChange}
        overlay
        pageSearch={{ from: current.id, fromPage: page }}
        onOpen={() => {
          navigate({
            to: ".",
            search: (previous) => ({ ...previous, item: item.id }),
            resetScroll: false,
          }).catch(noop);
        }}
        onTrashed={leave}
        onMembershipRemoved={(collectionId) => {
          if (collectionId === current.id) {
            leave();
          }
        }}
      >
        <DropdownMenuItem
          onClick={() => {
            // Let the menu close and return focus before the picker takes it.
            requestAnimationFrame(() => {
              setMoving(true);
            });
          }}
        >
          <ItemMoveIcon className="size-4" />
          Move to…
        </DropdownMenuItem>
      </ItemActionsMenu>
      <Popover open={moving} onOpenChange={setMoving}>
        <PopoverContent
          aria-label="Move to"
          anchor={anchor}
          align="end"
          side="bottom"
          className="w-[300px] gap-0 rounded-[14px] border border-border-raised p-0 font-mono"
        >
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
                    setMoving(false);
                    leave();
                  }
                  return ok;
                });
            }}
          />
        </PopoverContent>
      </Popover>
    </>
  );
};
