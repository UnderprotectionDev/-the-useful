import { createFileRoute } from "@tanstack/react-router";

import {
  InboxError,
  InboxLoading,
  InboxView,
} from "@/features/inbox/ui/views/inbox-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/inbox")({
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.items.inbox.queryOptions());
  },
  pendingComponent: InboxLoading,
  errorComponent: InboxError,
  component: InboxView,
});
