import type {
  TrashedItemDetail,
  TrashedItemSummary,
} from "@/features/items/schemas";

import { TrashThumbnail } from "./trash-item-summary";

export const TrashDialogItem = ({
  detail,
  summary,
}: {
  detail: TrashedItemDetail;
  summary?: TrashedItemSummary;
}) => (
  <div className="flex items-center gap-3 border-b border-border-raised pb-4">
    <TrashThumbnail
      entry={{
        ...detail,
        preview: summary?.preview,
        previewAssetId: summary?.previewAssetId,
      }}
      className="h-15 w-28"
    />
    <div className="min-w-0">
      {detail.itemType !== null && (
        <div className="text-label text-subtle-foreground">
          {detail.itemType}
        </div>
      )}
      <p className="text-body font-semibold wrap-anywhere">{detail.title}</p>
    </div>
  </div>
);
