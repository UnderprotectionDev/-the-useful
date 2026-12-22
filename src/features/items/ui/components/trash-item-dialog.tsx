import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

import { useLifecycleUndo } from "@/features/items/hooks/use-lifecycle-undo";
import type {
  MovedItemNotice,
  PreviousLifecycle,
} from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";
import {
  libraryWrites,
  useInvalidateLibrary,
} from "@/lib/orpc/use-invalidate-library";

import type { LifecycleDialogControl } from "./lifecycle-confirmation";
import { LifecycleConfirmation } from "./lifecycle-confirmation";

export const TrashItemDialog = ({
  detail,
  lifecycle,
  refreshing,
  control,
}: {
  detail: MovedItemNotice;
  lifecycle: PreviousLifecycle;
  refreshing: boolean;
  control?: LifecycleDialogControl;
}) => {
  const { id, title, createdAt, itemType, validity } = detail;
  const invalidate = useInvalidateLibrary();
  const navigate = useNavigate();
  const notify = useLifecycleUndo(
    id,
    title,
    "trash",
    lifecycle,
    lifecycle === "active"
      ? { id, title, createdAt, itemType, validity }
      : undefined
  );
  return (
    <LifecycleConfirmation
      action="Move to Trash"
      title="Move to Trash"
      icon={<Trash2 aria-hidden="true" />}
      pendingLabel="Moving…"
      failureMessage="Unable to move Item to Trash. Try again."
      refreshing={refreshing}
      onComplete={notify}
      destructive
      control={control}
      options={rpcQuery.items.trash.mutationOptions()}
      input={{ id }}
      invalidate={async () => {
        await invalidate(libraryWrites.trash([id]));
      }}
      afterClose={async () => {
        await navigate({
          to: lifecycle === "active" ? "/all-items" : "/trash",
          replace: true,
        });
      }}
      description={
        <>
          Move <strong className="wrap-anywhere">{title}</strong> to Trash? Its
          previous Lifecycle, Content, files, Memberships and Relationships will
          be kept for Restore.
        </>
      }
    />
  );
};
