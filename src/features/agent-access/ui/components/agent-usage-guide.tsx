import { useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { agentUsageGuide } from "@/features/agent-access/usage-guide";

export const AgentUsageGuide = () => {
  const title = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" />}>
        Agent usage guide
      </DialogTrigger>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        initialFocus={title}
      >
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12">
          <DialogTitle ref={title} tabIndex={-1}>
            Agent usage guide
          </DialogTitle>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
          <p className="text-muted-foreground">
            Agent connections receive this guidance when they connect. The
            server still enforces each connection’s permissions.
          </p>
          {agentUsageGuide.map(({ heading, steps }) => (
            <section key={heading} className="space-y-2">
              <h3 className="font-semibold">{heading}</h3>
              <ul className="list-disc space-y-2 ps-5">
                {steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
