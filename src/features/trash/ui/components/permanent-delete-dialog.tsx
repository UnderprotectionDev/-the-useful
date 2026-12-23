import { useNavigate } from "@tanstack/react-router";
import { FileIcon, Link as LinkIcon } from "lucide-react";

import { TrashIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { assetNodes, LifecycleConfirmation } from "@/features/items/public";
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

import {
  countLabel,
  EffectGroup,
  EffectRow,
  EffectSummary,
  TrashDialogItem,
} from "./trash-dialog-item";

const listFormat = new Intl.ListFormat("en");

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
  const kept = new Set(detail.keptFiles.map(({ assetId }) => assetId));
  const removedFiles = [
    ...new Map(
      assetNodes(detail.content).map(({ attrs }) => [attrs.assetId, attrs])
    ).values(),
  ].filter(({ assetId }) => !kept.has(assetId));
  return (
    <LifecycleConfirmation
      action="Delete permanently"
      title="Delete permanently?"
      icon={<TrashIcon aria-hidden="true" />}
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
      <EffectSummary>
        <EffectGroup title="Removed">
          <EffectRow
            icon={LinkIcon}
            detail={`${countLabel(detail.memberships.length, "Collection Membership")} · ${countLabel(detail.relationships.length, "Relationship")}`}
          >
            <p className="font-medium">This Item</p>
          </EffectRow>
          {removedFiles.map(({ assetId, filename }) => (
            <EffectRow
              key={assetId}
              icon={FileIcon}
              detail="Only this Item uses it"
            >
              <p className="font-mono font-medium">{filename}</p>
            </EffectRow>
          ))}
        </EffectGroup>
        {detail.keptFiles.length > 0 && (
          <EffectGroup title="Kept">
            {detail.keptFiles.map(({ assetId, filename, usedBy }) => (
              <EffectRow
                key={assetId}
                icon={FileIcon}
                detail={`Also used by ${listFormat.format(usedBy.map((entry) => entry.title))}`}
              >
                <p className="font-mono font-medium">{filename}</p>
              </EffectRow>
            ))}
          </EffectGroup>
        )}
      </EffectSummary>
      <p className="text-body">This cannot be undone.</p>
    </LifecycleConfirmation>
  );
};
