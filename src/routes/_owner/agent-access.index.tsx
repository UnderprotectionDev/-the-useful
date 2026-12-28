import { createFileRoute } from "@tanstack/react-router";

import {
  AgentAccessError,
  AgentAccessLoading,
  AgentAccessView,
} from "@/features/agent-access/ui/views/agent-access-view";
import { rpcQuery } from "@/lib/orpc/query";
import { pageHead } from "@/lib/page-title";

export const Route = createFileRoute("/_owner/agent-access/")({
  loader: async ({ context }) => {
    await context.queryClient.query(rpcQuery.agentAccess.list.queryOptions());
  },
  pendingComponent: AgentAccessLoading,
  errorComponent: AgentAccessError,
  head: () => pageHead("Agent connections"),
  component: AgentAccessView,
});
