import { useNavigate } from "@tanstack/react-router";
import { ArchiveRestore, Check } from "lucide-react";

import {
  LifecycleConfirmation,
  useInvalidateItemLifecycle,
} from "@/features/items/public";
import { previousLifecycleLabels } from "@/features/items/schemas";
import type {
  TrashedItemDetail,
  TrashedItemSummary,
} from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

import { TrashDialogItem } from "./trash-dialog-item";
import {
  RemovedMemberships,
  RestoreLifecycle,
  RestorePath,
  TrashThumbnail,
} from "./trash-item-summary";

export const RestoreItemDialog = ({
  detail,
  refreshing,
  summary,
}: {
  detail: TrashedItemDetail;
  refreshing: boolean;
  summary?: TrashedItemSummary;
}) => {
  const { id, title, previousLifecycle, memberships } = detail;
  const [first, ...other] = memberships;
  const destination = previousLifecycle === "archived" ? "Archive" : "Inbox";
  const invalidate = useInvalidateItemLifecycle(id, "restore");
  const navigate = useNavigate();
  return (
    <LifecycleConfirmation
      action="Restore"
      title="Restore Item?"
      icon={<ArchiveRestore aria-hidden="true" />}
      appearance="restore"
      pendingLabel="Restoring…"
      failureMessage="Unable to restore Item. Try again."
      refreshing={refreshing}
      options={rpcQuery.items.restore.mutationOptions()}
      input={{ id }}
      invalidate={invalidate}
      afterClose={async () => {
        await navigate({
          to: "/items/$itemId",
          params: { itemId: id },
          replace: true,
        });
      }}
      description={`Restore ${title} to ${previousLifecycleLabels[previousLifecycle]}?`}
    >
      <TrashDialogItem detail={detail} summary={summary} />
      <div className="space-y-2 text-label">
        <h3 className="text-subtle-foreground">After Restore</h3>
        <RestoreLifecycle lifecycle={previousLifecycle} />
      </div>
      <div className="space-y-2 text-label">
        <h3 className="text-subtle-foreground">
          {first ? "Collection preview" : "Destination"}
        </h3>
        {first ? <RestorePath path={first.path} /> : <p>{destination}</p>}
        <div className="flex items-center gap-3 rounded-md border border-selected-ring bg-selection p-2">
          <TrashThumbnail
            entry={{
              ...detail,
              preview: summary?.preview,
              previewAssetId: summary?.previewAssetId,
            }}
            className="h-15 w-20"
          />
          <div className="min-w-0 space-y-0.5 wrap-anywhere">
            <p className="font-semibold">{title}</p>
            {detail.description !== null && detail.description !== "" && (
              <p className="line-clamp-2 text-caption text-muted-foreground">
                {detail.description}
              </p>
            )}
            {detail.itemType && (
              <p className="text-caption text-subtle-foreground">
                {detail.itemType}
              </p>
            )}
          </div>
        </div>
        {other.length > 0 && (
          <ul
            aria-label="Other surviving Memberships"
            className="max-h-28 space-y-1 overflow-y-auto"
          >
            {other.map(({ collectionId, path }) => (
              <li key={collectionId}>
                <RestorePath path={path} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <section className="space-y-2 border-b border-border-raised pb-3 text-label text-subtle-foreground">
        {detail.removedMemberships.length > 0 && (
          <>
            <h3>Not restored</h3>
            <RemovedMemberships memberships={detail.removedMemberships} />
          </>
        )}
        <p>Deleted Collections are not recreated.</p>
      </section>
      <p className="flex gap-2 text-body-sm text-muted-foreground">
        <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        Content, files and surviving Relationships are kept. Stance, Maturity
        and Validity stay unchanged.
      </p>
    </LifecycleConfirmation>
  );
};
