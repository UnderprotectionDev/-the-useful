import { createFileRoute } from "@tanstack/react-router";

import { InboxError, InboxView } from "@/features/inbox/ui/views/inbox-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/inbox")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.query(rpcQuery.items.inbox.queryOptions()),
      context.queryClient.query(rpcQuery.collections.list.queryOptions()),
    ]);
  },
  pendingComponent: () => <output>Loading Inbox…</output>,
  errorComponent: InboxError,
  component: InboxView,
});
