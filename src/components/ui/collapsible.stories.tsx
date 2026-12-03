import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { expect } from "storybook/test";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

interface DiffLine {
  kind: "added" | "removed";
  text: string;
}

const ProposalCard = ({
  title,
  changes,
  summary,
  defaultOpen = false,
}: {
  title: string;
  changes: DiffLine[];
  summary: string;
  defaultOpen?: boolean;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="flex w-full max-w-[420px] min-w-0 flex-col gap-2 self-start rounded-md border bg-card p-4"
    >
      <p className="font-mono text-mono-sm text-subtle-foreground">
        PROPOSAL · cx-agent
      </p>
      <p className="text-body font-medium">{title}</p>
      <CollapsibleTrigger className="flex h-7 w-fit items-center gap-1.5 rounded-sm text-label text-muted-foreground outline-none hover:text-foreground focus-visible:focus-ring aria-expanded:text-foreground">
        {open ? (
          <ChevronDown aria-hidden="true" className="size-3.5" />
        ) : (
          <ChevronRight aria-hidden="true" className="size-3.5" />
        )}
        {open ? "Hide changes" : summary}
        {open ? (
          <span className="font-mono text-mono-sm text-subtle-foreground">
            {changeCount(changes)}
          </span>
        ) : null}
      </CollapsibleTrigger>
      <CollapsibleContent className="rounded-md border bg-background py-2">
        {changes.map((line) => (
          <p
            key={line.text}
            className={cn(
              "px-3 font-mono text-mono wrap-anywhere",
              line.kind === "added" ? "text-success" : "text-destructive"
            )}
          >
            <span className="sr-only">
              {line.kind === "added" ? "Added: " : "Removed: "}
            </span>
            <span aria-hidden="true">{line.kind === "added" ? "+" : "−"}</span>{" "}
            {line.text}
          </p>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
};

const changeCount = (changes: DiffLine[]) => {
  const added = changes.filter((line) => line.kind === "added").length;
  return `+${added} −${changes.length - added}`;
};

const CollapsibleDemo = () => (
  <div className="grid items-start gap-6 xl:grid-cols-2">
    <ProposalCard
      defaultOpen
      title="Update rate-limit caveat on search_items"
      summary="Show changes"
      changes={[
        { kind: "removed", text: "Limit is 60 requests per minute." },
        { kind: "added", text: "Limit is 120 requests per minute." },
        { kind: "added", text: "Burst of 20 allowed." },
      ]}
    />
    <ProposalCard
      title="Tag 4 parts as AI & Workflows"
      summary="Show 4 changes"
      changes={[
        { kind: "added", text: "Research skill → AI & Workflows" },
        { kind: "added", text: "Prompt: summarise PR → AI & Workflows" },
        { kind: "added", text: "search_items → AI & Workflows" },
        { kind: "added", text: "Feature brief → AI & Workflows" },
      ]}
    />
  </div>
);

const meta = {
  title: "Components/Collapsible",
  component: Collapsible,
} satisfies Meta<typeof Collapsible>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Proposal: Story = { render: () => <CollapsibleDemo /> };

export const Collapsed: Story = {
  ...Proposal,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /Hide changes/u })
    );
    await expect(
      canvas.queryByText(/Limit is 60 requests per minute/u)
    ).not.toBeInTheDocument();
  },
};
