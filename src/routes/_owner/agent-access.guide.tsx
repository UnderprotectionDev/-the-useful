import { createFileRoute } from "@tanstack/react-router";

import { AgentUsageGuideView } from "@/features/agent-access/ui/views/agent-usage-guide-view";

export const Route = createFileRoute("/_owner/agent-access/guide")({
  component: AgentUsageGuideView,
});
