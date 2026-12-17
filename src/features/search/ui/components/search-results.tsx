import { Link } from "@tanstack/react-router";
import { FolderOpen } from "lucide-react";

import {
  itemRowIconClassName,
  itemRowLinkClassName,
} from "@/components/layout/item-row-styles";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { ItemSummaryRow } from "@/features/items/public";
import {
  formatOrigin,
  stanceLabels,
  validityLabels,
} from "@/features/items/schemas";
import type { SearchResult } from "@/features/search/schemas";

export const ItemResults = ({
  entries,
  onOpen,
}: {
  entries: SearchResult["items"];
  onOpen?: (id: string) => void;
}) => (
  <section aria-label="Item results" className="space-y-2">
    <h2 className="text-title font-semibold">Items</h2>
    <Card className="py-0">
      <ul aria-label="Matching Items" className="divide-y">
        {entries.map((entry) => (
          <ItemSummaryRow
            key={entry.id}
            item={entry}
            onOpen={onOpen}
            badges={
              <>
                {entry.itemType !== null && (
                  <Badge variant="secondary">{entry.itemType}</Badge>
                )}
                {entry.lifecycle === "archived" && (
                  <Badge variant="secondary">Archived</Badge>
                )}
                {entry.validity === "deprecated" && (
                  <Badge variant="secondary">{validityLabels.deprecated}</Badge>
                )}
              </>
            }
          >
            {entry.summary && (
              <ItemDescription className="wrap-break-word">
                {entry.summary}
              </ItemDescription>
            )}
            <p className="text-xs wrap-break-word text-muted-foreground">
              {entry.maturity === "raw" ? "Raw" : "Reviewed"} ·{" "}
              {entry.validity !== "deprecated" &&
                `${validityLabels[entry.validity]} · `}
              {stanceLabels[entry.stance]} · {formatOrigin(entry.origin)}
            </p>
            <p className="text-xs wrap-break-word text-muted-foreground">
              {entry.memberships.map(({ path }) => path).join(" · ") ||
                (entry.lifecycle === "active" ? "Inbox" : "No Collection")}
            </p>
          </ItemSummaryRow>
        ))}
      </ul>
    </Card>
  </section>
);

export const CollectionResults = ({
  entries,
}: {
  entries: SearchResult["collections"];
}) => (
  <section aria-label="Collection results" className="space-y-2">
    <h2 className="text-title font-semibold">Collections</h2>
    <Card className="py-0">
      <ul aria-label="Matching Collections" className="divide-y">
        {entries.map((entry) => (
          <Item
            key={entry.collectionId}
            render={<li />}
            className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight"
          >
            <ItemMedia variant="icon" className={itemRowIconClassName}>
              <FolderOpen aria-hidden="true" />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="line-clamp-none">
                <Link
                  to="/collections/$collectionId"
                  params={{ collectionId: entry.collectionId }}
                  className={itemRowLinkClassName}
                >
                  {entry.name}
                </Link>
              </ItemTitle>
              <ItemDescription className="wrap-break-word">
                {entry.path}
              </ItemDescription>
              {entry.description !== "" && (
                <ItemDescription className="wrap-break-word">
                  {entry.description}
                </ItemDescription>
              )}
            </ItemContent>
          </Item>
        ))}
      </ul>
    </Card>
  </section>
);
