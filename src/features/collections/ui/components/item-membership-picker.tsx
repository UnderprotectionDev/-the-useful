import { useQuery } from "@tanstack/react-query";

import { useItemActions } from "@/features/collections/hooks/use-item-actions";
import { rpcQuery } from "@/lib/orpc/query";

import { CollectionPicker } from "./collection-picker";

// Current Memberships stay visible as unavailable destinations.
export const ItemMembershipPicker = ({ itemId }: { itemId: string }) => {
  const actions = useItemActions();
  const collections = useQuery(rpcQuery.collections.list.queryOptions());
  const detail = useQuery(
    rpcQuery.items.detail.queryOptions({ input: { id: itemId } })
  );
  if (detail.isError || collections.isError) {
    return (
      <p role="alert" className="p-3 text-caption text-muted-foreground">
        Unable to load Memberships.
      </p>
    );
  }
  if (detail.isPending || collections.isPending) {
    return (
      <output className="block p-3 text-caption text-muted-foreground">
        Loading Memberships…
      </output>
    );
  }
  return (
    <CollectionPicker
      label="Add to Collection"
      collections={collections.data}
      memberships={
        new Set(detail.data.memberships.map(({ collectionId }) => collectionId))
      }
      disabled={actions.pending || detail.isFetching}
      onSelect={({ id, name }) => {
        void actions.add({ itemIds: [itemId], collectionId: id }, name);
      }}
    />
  );
};
