import { Archive } from "lucide-react";

import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import { rpcQuery } from "@/lib/orpc/query";

import { LifecycleConfirmation } from "./lifecycle-confirmation";

export const ArchiveItemDialog = ({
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
  const invalidate = useInvalidateItemLifecycle(id, "library");
  return (
    <LifecycleConfirmation
      action="Archive"
      title="Archive Item"
      icon={<Archive aria-hidden="true" />}
      pendingLabel="Archiving…"
      failureMessage="Unable to archive Item. Try again."
      refreshing={refreshing}
      control={control}
      options={rpcQuery.items.archive.mutationOptions()}
      input={{ id }}
      invalidate={invalidate}
      description={
        <>
          Archive <strong className="wrap-anywhere">{title}</strong>? It will no
          longer appear in All Items, Collections or Inbox, but its Content,
          files, Memberships and Relationships will remain available in Archive.
        </>
      }
    />
  );
};
