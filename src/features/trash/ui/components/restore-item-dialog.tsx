import { useNavigate } from "@tanstack/react-router";
import { ArchiveRestore } from "lucide-react";
import type { z } from "zod";

import {
  LifecycleConfirmation,
  useInvalidateItemLifecycle,
} from "@/features/items/public";
import { previousLifecycleLabels } from "@/features/items/schemas";
import type { trashedItemDetail } from "@/features/items/schemas";
import { rpcQuery } from "@/lib/orpc/query";

export const RestoreItemDialog = ({
  detail,
  refreshing,
}: {
  detail: z.infer<typeof trashedItemDetail>;
  refreshing: boolean;
}) => {
  const { id, title, previousLifecycle, memberships } = detail;
  const activeDestination =
    memberships.length === 0 ? "Inbox" : "its current Memberships";
  const destination =
    previousLifecycle === "archived" ? "Archive" : activeDestination;
  const invalidate = useInvalidateItemLifecycle(id, "restore");
  const navigate = useNavigate();
  return (
    <LifecycleConfirmation
      action="Restore"
      title="Restore Item"
      icon={<ArchiveRestore aria-hidden="true" />}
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
      description={
        <>
          Restore <strong className="wrap-anywhere">{title}</strong> to{" "}
          {previousLifecycleLabels[previousLifecycle]}? It will return to{" "}
          {destination}. Content, files and surviving Relationships will be
          preserved.
        </>
      }
    >
      <div className="space-y-1 text-sm">
        <p className="font-medium">Current Memberships</p>
        {memberships.length === 0 ? (
          <p className="text-muted-foreground">No Memberships.</p>
        ) : (
          <ul className="max-h-40 list-inside list-disc overflow-y-auto wrap-anywhere">
            {memberships.map(({ collectionId, path }) => (
              <li key={collectionId}>{path}</li>
            ))}
          </ul>
        )}
      </div>
    </LifecycleConfirmation>
  );
};
