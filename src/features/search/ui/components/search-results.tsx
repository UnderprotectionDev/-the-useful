import { Link } from "@tanstack/react-router";
import { FileText, FolderOpen } from "lucide-react";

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
import {
  formatOrigin,
  stanceLabels,
  validityLabels,
} from "@/features/items/schemas";
import type { SearchResult } from "@/features/search/schemas";

export const ItemResults = ({
  entries,
}: {
  entries: SearchResult["items"];
}) => (
  <section aria-label="Item results" className="space-y-2">
    <h2 className="text-title font-semibold">Items</h2>
    <Card className="py-0">
      <ul aria-label="Matching Items" className="divide-y">
        {entries.map((entry) => (
          <Item
            key={entry.id}
            render={<li />}
            className="group relative min-w-0 flex-nowrap gap-3 rounded-none border-0 p-4 focus-within:bg-highlight hover:bg-highlight"
          >
            <ItemMedia variant="icon" className={itemRowIconClassName}>
              {entry.previewAssetId === null ? (
                <FileText aria-hidden="true" />
              ) : (
                <img
                  alt=""
                  loading="lazy"
                  className="size-full rounded-md object-cover"
                  src={`/api/assets/${entry.previewAssetId}?view=thumbnail`}
                />
              )}
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="line-clamp-none flex w-full min-w-0 flex-wrap gap-2">
                <Link
                  to="/items/$itemId"
                  params={{ itemId: entry.id }}
                  className={itemRowLinkClassName}
                >
                  {entry.title}
                </Link>
                {entry.itemType !== null && (
                  <Badge variant="secondary">{entry.itemType}</Badge>
                )}
                {entry.lifecycle === "archived" && (
                  <Badge variant="secondary">Archived</Badge>
                )}
                {entry.validity === "deprecated" && (
                  <Badge variant="secondary">{validityLabels.deprecated}</Badge>
                )}
              </ItemTitle>
              {entry.description !== null && entry.description !== "" && (
                <ItemDescription className="wrap-break-word">
                  {entry.description}
                </ItemDescription>
              )}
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
            </ItemContent>
          </Item>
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
              {entry.description !== null && entry.description !== "" && (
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
