import { createFileRoute } from "@tanstack/react-router";

import { inboxSearch } from "@/features/inbox/params";
import { inboxOptions } from "@/features/inbox/queries";
import {
  InboxError,
  InboxLoading,
} from "@/features/inbox/ui/components/inbox-states";
import { InboxView } from "@/features/inbox/ui/views/inbox-view";
import { pageHead } from "@/lib/page-title";

export const Route = createFileRoute("/_owner/inbox")({
  validateSearch: inboxSearch,
  loader: async ({ context }) => {
    await context.queryClient.infiniteQuery(inboxOptions());
  },
  pendingComponent: InboxLoading,
  errorComponent: InboxError,
  head: () => pageHead("Inbox"),
  component: InboxView,
});
