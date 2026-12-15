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
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
        initialFocus={title}
      >
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1}>
            Agent usage guide
          </DialogTitle>
        </DialogHeader>
        {agentUsageGuide.map(({ heading, steps }) => (
          <section key={heading} className="space-y-2">
            <h2 className="font-semibold">{heading}</h2>
            <ul className="list-disc space-y-2 ps-5">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
};
