import { createFileRoute } from "@tanstack/react-router";

import { inboxSearch } from "@/features/inbox/params";
import {
  InboxError,
  InboxLoading,
} from "@/features/inbox/ui/components/inbox-states";
import { InboxView } from "@/features/inbox/ui/views/inbox-view";
import { rpcQuery } from "@/lib/orpc/query";

export const Route = createFileRoute("/_owner/inbox")({
  validateSearch: inboxSearch,
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.items.inbox.queryOptions());
  },
  pendingComponent: InboxLoading,
  errorComponent: InboxError,
  component: InboxView,
});
