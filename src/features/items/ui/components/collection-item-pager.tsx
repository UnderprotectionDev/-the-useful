import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { useCollectionItemSequence } from "@/features/collections/public";
import {
  ItemPagerFrame,
  ItemPagerStep,
} from "@/features/items/ui/components/item-pager";
import { rpcQuery } from "@/lib/orpc/query";

// Item page navigation: "1 of 58 in Mobile apps", linking to neighbouring
// Item pages while keeping the Collection origin in the URL.
export const CollectionItemPager = ({
  collectionId,
  page,
  itemId,
}: {
  collectionId: string;
  page: number;
  itemId: string;
}) => {
  const sequence = useCollectionItemSequence(collectionId, page, itemId);
  const { data: collections } = useQuery(
    rpcQuery.collections.list.queryOptions()
  );
  const name = collections?.find((entry) => entry.id === collectionId)?.name;
  if (
    sequence.position === undefined ||
    sequence.total === undefined ||
    name === undefined
  ) {
    return null;
  }
  return (
    <ItemPagerFrame
      name="Items in this Collection"
      label={`${sequence.position} of ${sequence.total} in ${name}`}
      renderStep={(direction) => (
        <ItemPagerStep
          direction={direction}
          step={sequence[direction]}
          renderLink={({ itemId: target, page: targetPage }, props) => (
            <Link
              {...props}
              to="/items/$itemId"
              params={{ itemId: target }}
              search={(previous) => ({
                ...previous,
                from: collectionId,
                fromPage: targetPage === 0 ? undefined : targetPage,
              })}
            />
          )}
        />
      )}
    />
  );
};
