import { rpcQuery } from "@/lib/orpc/query";

// Queries derived from Membership rows. Refresh them after any write that
// adds, removes or cascades Memberships; omit itemId to cover every Item.
export const membershipQueryKeys = (itemId?: string) => [
  itemId === undefined
    ? rpcQuery.items.detail.key()
    : rpcQuery.items.detail.key({ input: { id: itemId } }),
  ...(itemId === undefined ? [rpcQuery.items.trashedDetail.key()] : []),
  rpcQuery.items.listOpen.key(),
  rpcQuery.items.listPinned.key(),
  rpcQuery.items.inbox.key(),
  rpcQuery.library.home.key(),
  rpcQuery.items.allItems.key(),
  rpcQuery.items.review.list.key(),
  rpcQuery.items.relationshipTargets.key(),
  rpcQuery.collections.listItems.key(),
  rpcQuery.collections.itemIds.key(),
  rpcQuery.search.key(),
];
