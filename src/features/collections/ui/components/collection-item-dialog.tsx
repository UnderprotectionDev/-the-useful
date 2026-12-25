import { noop, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { collectionLineage } from "@/features/collections/hierarchy";
import { useCollectionItemSequence } from "@/features/collections/hooks/use-collection-item-sequence";
import type { CollectionItemStep } from "@/features/collections/hooks/use-collection-item-sequence";
import { spaceColor } from "@/features/collections/space-color";
import { GalleryPreview, ItemDialog } from "@/features/items/public";
import { rpcQuery } from "@/lib/orpc/query";

// Item opened over its Collection: URL-addressed by `item` and `page` search
// params so back, refresh and links reopen the same Item in place.
export const CollectionItemDialog = ({
  collectionId,
  page,
  itemId,
}: {
  collectionId: string;
  page: number;
  itemId: string | undefined;
}) => {
  const navigate = useNavigate();
  // Keep the last Item's place while the dialog animates closed.
  const [shownId, setShownId] = useState(itemId);
  if (itemId !== undefined && itemId !== shownId) {
    setShownId(itemId);
  }
  const sequence = useCollectionItemSequence(collectionId, page, shownId ?? "");
  const { data: collections = [] } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const current = collections.find((entry) => entry.id === collectionId);
  const lineage = current ? collectionLineage(collections, current) : [];

  const step = (target: CollectionItemStep | undefined) =>
    target &&
    (() => {
      navigate({
        to: ".",
        search: (previous) => ({
          ...previous,
          item: target.itemId,
          page: target.page === 0 ? undefined : target.page,
        }),
        replace: true,
        resetScroll: false,
      }).catch(noop);
    });

  return (
    <ItemDialog
      itemId={itemId}
      ink={spaceColor(lineage[0]?.name ?? "")}
      origin={
        <>
          {lineage.slice(0, -1).map((entry, index) => (
            <span
              key={entry.id}
              className={index === 0 ? "text-(--space-ink)" : undefined}
            >
              {entry.name} ›{" "}
            </span>
          ))}
          <span
            className={
              lineage.length === 1 ? "text-(--space-ink)" : "text-foreground"
            }
          >
            {current?.name}
          </span>
        </>
      }
      pager={
        sequence.position !== undefined && sequence.total !== undefined
          ? {
              name: "Items in this Collection",
              label: `${sequence.position} of ${sequence.total}`,
              previous: step(sequence.previous),
              next: step(sequence.next),
            }
          : undefined
      }
      openedFrom={collectionId}
      pageSearch={{
        from: collectionId,
        fromPage: page === 0 ? undefined : page,
      }}
      imagePreview={
        sequence.entry && sequence.entry.previewAssetId !== null ? (
          <GalleryPreview
            key={sequence.entry.id}
            entry={sequence.entry}
            large
            className="aspect-auto size-full rounded-lg"
          />
        ) : undefined
      }
      onClose={() => {
        navigate({
          to: ".",
          search: (previous) => ({ ...previous, item: undefined }),
          resetScroll: false,
        }).catch(noop);
      }}
    />
  );
};
