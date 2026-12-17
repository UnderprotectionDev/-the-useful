import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import type { MouseEvent, ReactElement, ReactNode } from "react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import type { BrowseItemSummary } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

// A plain primary click opens the Item modal; modified clicks, middle clicks
// and the context menu keep the link's own behaviour (new tab, copy link).
export const opensInPlace = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

export const ItemSummaryRow = ({
  item,
  badges,
  children,
  actions,
  onOpen,
}: {
  item: Pick<
    BrowseItemSummary,
    "id" | "title" | "description" | "previewAssetId"
  >;
  badges: ReactNode;
  children: ReactNode;
  actions?: ReactElement;
  // Opens the Item in place instead of following the link on a plain click.
  onOpen?: (id: string) => void;
}) => (
  <Item
    render={<li />}
    className={cn(
      "group relative min-w-0 gap-3 rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight",
      actions === undefined ? "flex-nowrap" : "sm:flex-nowrap"
    )}
  >
    <ItemMedia variant="icon" className={itemRowIconClassName}>
      {item.previewAssetId === null ? (
        <FileText aria-hidden="true" />
      ) : (
        <img
          alt=""
          loading="lazy"
          className="size-full rounded-md object-cover"
          src={`/api/assets/${item.previewAssetId}?view=thumbnail`}
        />
      )}
    </ItemMedia>
    <ItemContent className="min-w-0">
      <ItemTitle className="line-clamp-none flex w-full min-w-0 flex-wrap gap-2">
        <Link
          className={itemRowLinkClassName}
          data-item-card={item.id}
          params={{ itemId: item.id }}
          to="/items/$itemId"
          onClick={
            onOpen &&
            ((event) => {
              if (opensInPlace(event)) {
                event.preventDefault();
                onOpen(item.id);
              }
            })
          }
        >
          {item.title}
        </Link>
        {badges}
      </ItemTitle>
      {item.description !== null && item.description !== "" && (
        <ItemDescription className="wrap-break-word">
          {item.description}
        </ItemDescription>
      )}
      {children}
    </ItemContent>
    {actions !== undefined && (
      <ItemActions className="relative z-10 w-full flex-wrap justify-end sm:w-auto sm:max-w-44 sm:shrink-0">
        {actions}
      </ItemActions>
    )}
  </Item>
);
