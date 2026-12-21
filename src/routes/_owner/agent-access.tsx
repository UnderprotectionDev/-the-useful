import { createFileRoute } from "@tanstack/react-router";

import { AgentAccessLayout } from "@/features/agent-access/ui/views/agent-access-view";

export const Route = createFileRoute("/_owner/agent-access")({
  component: AgentAccessLayout,
});
