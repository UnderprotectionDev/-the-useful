import { createFileRoute } from "@tanstack/react-router";

import { AgentUsageGuideView } from "@/features/agent-access/ui/views/agent-usage-guide-view";
import { pageHead } from "@/lib/page-title";

export const Route = createFileRoute("/_owner/agent-access/guide")({
  head: () => pageHead("Agent guide"),
  component: AgentUsageGuideView,
});
