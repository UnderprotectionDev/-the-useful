import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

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

export const ItemSummaryRow = ({
  item,
  badges,
  children,
  actions,
}: {
  item: Pick<
    BrowseItemSummary,
    "id" | "title" | "description" | "previewAssetId"
  >;
  badges: ReactNode;
  children: ReactNode;
  actions?: ReactElement;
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
          params={{ itemId: item.id }}
          to="/items/$itemId"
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
