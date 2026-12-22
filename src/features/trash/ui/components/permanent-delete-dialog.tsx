import { useNavigate } from "@tanstack/react-router";
import { FileIcon, ImageIcon, Trash2 } from "lucide-react";

import { toast } from "@/components/ui/toast";
import { LifecycleConfirmation } from "@/features/items/public";
import type { LifecycleDialogControl } from "@/features/items/public";
import type {
  PreviousLifecycle,
  TrashedItemDetail,
} from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
} from "@/lib/orpc/use-invalidate-library";

import { TrashDialogItem } from "./trash-dialog-item";
import { TrashThumbnail } from "./trash-item-summary";

export const PermanentDeleteDialog = ({
  detail,
  refreshing,
  control,
  was,
}: {
  detail: TrashedItemDetail;
  refreshing: boolean;
  control: LifecycleDialogControl;
  was?: PreviousLifecycle;
}) => {
  const invalidate = useInvalidateLibrary();
  const navigate = useNavigate();
  return (
    <LifecycleConfirmation
      action="Delete permanently"
      title="Delete permanently?"
      icon={<Trash2 aria-hidden="true" />}
      appearance="delete"
      pendingLabel="Deleting…"
      failureMessage="Unable to delete Item permanently. Try again."
      refreshing={refreshing}
      destructive
      control={control}
      options={rpcQuery.items.deletePermanently.mutationOptions()}
      input={{ id: detail.id, confirmed: true }}
      invalidate={async () => {
        await invalidate(libraryWrites.leaveTrash([detail.id]));
      }}
      afterClose={async () => {
        await navigate({ to: "/trash", search: { was }, replace: true });
        toast.add({
          title: "Item deleted permanently",
          description: detail.title,
        });
      }}
      description={`Permanently delete ${detail.title}? This cannot be undone.`}
    >
      <TrashDialogItem detail={detail} />
      <section className="space-y-1 text-body">
        <h3 className="text-label text-subtle-foreground">Removed</h3>
        <p>This Item</p>
        <p className="text-body-sm text-muted-foreground">
          {detail.memberships.length}{" "}
          {detail.memberships.length === 1 ? "Membership" : "Memberships"}
          {" · "}
          {detail.relationships.length}{" "}
          {detail.relationships.length === 1 ? "Relationship" : "Relationships"}
        </p>
        <p className="text-body-sm text-muted-foreground">
          Files used only by this Item
        </p>
      </section>
      {detail.keptFiles.length > 0 && (
        <section className="space-y-3 text-body-sm text-muted-foreground">
          <h3 className="text-label text-subtle-foreground">Kept</h3>
          {detail.keptFiles.map((file) => (
            <div key={file.assetId} className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-14 shrink-0 place-items-center rounded-sm bg-code">
                  {file.previewAssetId === null ? (
                    <FileIcon aria-hidden="true" className="size-4" />
                  ) : (
                    <ImageIcon aria-hidden="true" className="size-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-mono wrap-anywhere text-foreground">
                    {file.filename}
                  </p>
                  {file.mediaType !== null && (
                    <p className="text-caption">
                      {file.mediaType.split("/").at(-1)?.toUpperCase()}
                    </p>
                  )}
                </div>
              </div>
              <p className="text-label text-subtle-foreground">Still used by</p>
              <ul className="space-y-2">
                {file.usedBy.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3">
                    <TrashThumbnail
                      entry={{ ...entry, previewAssetId: file.previewAssetId }}
                      className="h-15 w-28"
                    />
                    <div className="min-w-0">
                      {entry.itemType !== null && (
                        <p className="text-label text-subtle-foreground">
                          {entry.itemType}
                        </p>
                      )}
                      <p className="font-semibold wrap-anywhere text-foreground">
                        {entry.title}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      <p className="text-body">This cannot be undone.</p>
    </LifecycleConfirmation>
  );
};
