import { and, eq, exists } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db/client.server";
import { membership } from "@/db/schema/memberships";
import { browseActiveItemSummaries } from "@/features/items/public.server";

export const browseCollectionItems = async (
  tx: DatabaseTransaction,
  ownerId: string,
  id: string,
  page: number
) =>
  await browseActiveItemSummaries(
    tx,
    ownerId,
    (itemId) =>
      exists(
        tx
          .select({ itemId: membership.itemId })
          .from(membership)
          .where(
            and(eq(membership.collectionId, id), eq(membership.itemId, itemId))
          )
      ),
    page
  );
