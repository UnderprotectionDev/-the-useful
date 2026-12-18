import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import { rpcQuery } from "@/lib/orpc/query";

import { LifecycleConfirmation } from "./lifecycle-confirmation";

export const TrashItemDialog = ({
  id,
  title,
  refreshing,
  control,
}: {
  id: string;
  title: string;
  refreshing: boolean;
  control?: { open: boolean; onOpenChange: (open: boolean) => void };
}) => {
  const invalidate = useInvalidateItemLifecycle(id, "trash");
  const navigate = useNavigate();
  return (
    <LifecycleConfirmation
      action="Move to Trash"
      title="Move to Trash"
      icon={<Trash2 aria-hidden="true" />}
      pendingLabel="Moving…"
      failureMessage="Unable to move Item to Trash. Try again."
      refreshing={refreshing}
      control={control}
      options={rpcQuery.items.trash.mutationOptions()}
      input={{ id }}
      invalidate={invalidate}
      afterClose={async () => {
        await navigate({ to: "/trash", replace: true });
      }}
      description={
        <>
          Move <strong className="wrap-anywhere">{title}</strong> to Trash? Its
          previous Lifecycle, Content, files, Memberships and Relationships will
          be kept. This is not permanent deletion.
        </>
      }
    />
  );
};
