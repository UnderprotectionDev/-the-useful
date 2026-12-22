import type {
  PreviousLifecycle,
  TrashCounts,
  TrashGroupCounts,
} from "@/features/items/schemas";
import { zeroBasedPages } from "@/lib/orpc/pages";
import { rpcQuery } from "@/lib/orpc/query";

// Kept apart from the view so the route loader stays out of the view chunk.
export const trashedOptions = ({ was }: { was?: PreviousLifecycle }) =>
  rpcQuery.items.trashed.infiniteOptions({
    input: (page: number) => ({ page, was }),
    ...zeroBasedPages,
  });

export const trashGroups = (
  counts: TrashCounts,
  was?: PreviousLifecycle
): TrashGroupCounts => {
  if (was !== undefined) {
    return counts[was];
  }
  const { active, archived } = counts;
  return {
    today: active.today + archived.today,
    week: active.week + archived.week,
    earlier: active.earlier + archived.earlier,
  };
};

export const trashTotal = (counts: TrashCounts, was?: PreviousLifecycle) =>
  Object.values(trashGroups(counts, was)).reduce(
    (sum, count) => sum + count,
    0
  );
