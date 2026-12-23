import { useNavigate } from "@tanstack/react-router";
import { Folder, Inbox, Link as LinkIcon, RotateCcw } from "lucide-react";

import { ArchivedIcon } from "@/components/ui/icons";
import {
  assetNodes,
  ItemPath,
  LifecycleConfirmation,
} from "@/features/items/public";
import { previousLifecycleLabels } from "@/features/items/schemas";
import type { TrashedItemDetail } from "@/features/items/schemas";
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

const ReturnRows = ({
  detail: { previousLifecycle, memberships },
}: {
  detail: TrashedItemDetail;
}) => (
  <>
    {previousLifecycle === "archived" && (
      <EffectRow icon={ArchivedIcon} detail="Hidden from normal discovery">
        <p className="font-medium">Archive</p>
      </EffectRow>
    )}
    {previousLifecycle === "active" && memberships.length === 0 && (
      <EffectRow icon={Inbox} detail="No Collection">
        <p className="font-medium">Inbox</p>
      </EffectRow>
    )}
    {memberships.map(({ collectionId, path }) => (
      <EffectRow key={collectionId} icon={Folder} detail="Collection">
        <p>
          <ItemPath path={path} />
        </p>
      </EffectRow>
    ))}
  </>
);

export const RestoreItemDialog = ({
  detail,
  refreshing,
  dimmed,
}: {
  detail: TrashedItemDetail;
  refreshing: boolean;
  dimmed: boolean;
}) => {
  const { id, title, previousLifecycle, removedMemberships } = detail;
  const files = new Set(
    assetNodes(detail.content).map(({ attrs }) => attrs.assetId)
  ).size;
  const kept = [
    detail.relationships.length > 0 &&
      countLabel(detail.relationships.length, "Relationship"),
    files > 0 && countLabel(files, "file"),
  ]
    .filter(Boolean)
    .join(" and ");
  const invalidate = useInvalidateLibrary();
  const navigate = useNavigate();
  return (
    <LifecycleConfirmation
      action="Restore"
      title="Restore Item?"
      icon={<RotateCcw aria-hidden="true" />}
      appearance="restore"
      dimmed={dimmed}
      pendingLabel="Restoring…"
      failureMessage="Unable to restore Item. Try again."
      refreshing={refreshing}
      options={rpcQuery.items.restore.mutationOptions()}
      input={{ id }}
      invalidate={async () => {
        await invalidate(libraryWrites.leaveTrash([id]));
      }}
      afterClose={async () => {
        await navigate({
          to: "/items/$itemId",
          params: { itemId: id },
          replace: true,
        });
      }}
      description={`Restore ${title} to ${previousLifecycleLabels[previousLifecycle]}?`}
    >
      <TrashDialogItem detail={detail} />
      <EffectSummary>
        <EffectGroup title="Returns to">
          <ReturnRows detail={detail} />
        </EffectGroup>
        {removedMemberships.length > 0 && (
          <EffectGroup title="Not restored" label="Deleted Collections">
            {removedMemberships.map(({ collectionId, path }) => (
              <EffectRow
                key={collectionId}
                icon={Folder}
                detail="Deleted Collection · not recreated"
              >
                <p className="font-mono text-muted-foreground">{path}</p>
              </EffectRow>
            ))}
          </EffectGroup>
        )}
        {kept !== "" && (
          <EffectGroup title="Kept with it">
            <EffectRow icon={LinkIcon}>
              <p className="font-medium">{kept}</p>
            </EffectRow>
          </EffectGroup>
        )}
      </EffectSummary>
      <p className="text-body">
        {previousLifecycle === "archived"
          ? "It leaves Trash and stays Archived."
          : "It leaves Trash and becomes Active again."}
      </p>
    </LifecycleConfirmation>
  );
};
