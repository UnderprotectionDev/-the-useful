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

const RevisionCard = ({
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
        REVISION · cx-agent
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
      <CollapsibleContent className="overflow-hidden rounded-md border bg-code py-1">
        {changes.map((line) => (
          <p
            key={line.text}
            className={cn(
              "px-3 font-mono text-mono wrap-anywhere text-code-foreground",
              line.kind === "added" ? "bg-diff-added" : "bg-diff-removed"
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
    <RevisionCard
      defaultOpen
      title="Update rate-limit caveat on search_items"
      summary="Show changes"
      changes={[
        { kind: "removed", text: "Limit is 60 requests per minute." },
        { kind: "added", text: "Limit is 120 requests per minute." },
        { kind: "added", text: "Burst of 20 allowed." },
      ]}
    />
    <RevisionCard
      title="Relate 4 Items to search_items"
      summary="Show 4 changes"
      changes={[
        { kind: "added", text: "Research skill → search_items" },
        { kind: "added", text: "Prompt: summarise PR → search_items" },
        { kind: "added", text: "Rate-limit notes → search_items" },
        { kind: "added", text: "Feature brief → search_items" },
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
export const Revision: Story = { render: () => <CollapsibleDemo /> };

export const Collapsed: Story = {
  ...Revision,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /Hide changes/u })
    );
    await expect(
      canvas.queryByText(/Limit is 60 requests per minute/u)
    ).not.toBeInTheDocument();
  },
};
