import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

import {
  AgentUsageGuideBody,
  AgentUsageGuideLead,
} from "@/features/agent-access/ui/components/agent-usage-guide";

// Paper 14.4: the guide as its own reading page under Agent connections.
export const AgentUsageGuideView = () => (
  <article
    data-page="flush"
    className="flex flex-col items-center px-6 pt-14 pb-24"
  >
    <div className="flex w-full max-w-reading flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <Link
            to="/agent-access"
            className="flex h-7 w-fit items-center gap-1.5 rounded-sm pr-2.5 text-label text-muted-foreground hover:text-foreground focus-visible:focus-ring"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Agent connections
          </Link>
          <h1 tabIndex={-1} className="text-h1 font-semibold outline-none">
            Agent usage guide
          </h1>
        </div>
        <AgentUsageGuideLead />
      </header>
      <AgentUsageGuideBody />
    </div>
  </article>
);
