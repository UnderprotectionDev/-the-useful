import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";

import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import { rpcQuery } from "@/lib/orpc/query";

import { LifecycleConfirmation } from "./lifecycle-confirmation";

export const PermanentDeleteDialog = ({
  id,
  title,
  refreshing,
}: {
  id: string;
  title: string;
  refreshing: boolean;
}) => {
  const invalidate = useInvalidateItemLifecycle(id, "deleted");
  const navigate = useNavigate();
  return (
    <LifecycleConfirmation
      action="Delete permanently"
      title="Delete permanently"
      icon={<Trash2 aria-hidden="true" />}
      pendingLabel="Deleting…"
      failureMessage="Unable to delete Item permanently. Try again."
      refreshing={refreshing}
      destructive
      options={rpcQuery.items.deletePermanently.mutationOptions()}
      input={{ id, confirmed: true }}
      invalidate={invalidate}
      afterClose={async () => {
        await navigate({ to: "/trash", replace: true });
      }}
      description={
        <>
          Permanently delete <strong className="wrap-anywhere">{title}</strong>?
          Its Content, Memberships, Relationships and unshared files will be
          removed. Files used by other Items will be kept. This cannot be
          undone.
        </>
      }
    />
  );
};
