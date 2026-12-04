import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Workflow } from "lucide-react";
import { expect, screen } from "storybook/test";

import { Badge } from "./badge";
import { HoverCard, HoverCardTrigger, HoverCardContent } from "./hover-card";

const meta = {
  title: "Components/Hover Card",
  component: HoverCard,
} satisfies Meta<typeof HoverCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Principle: Story = {
  render: () => (
    <p className="text-body-sm">
      Follows{" "}
      <HoverCard>
        <HoverCardTrigger
          href="#principle"
          delay={500}
          className="text-link underline underline-offset-3 focus-visible:focus-ring"
        >
          Agents add. You review.
        </HoverCardTrigger>
        <HoverCardContent
          align="start"
          alignOffset={0}
          className="flex w-[300px] max-w-[calc(100vw-32px)] flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <span className="flex size-5 items-center justify-center rounded-xs bg-space-mint text-space-foreground">
              <Workflow className="size-3.5" />
            </span>
            <span className="font-mono text-mono-sm text-subtle-foreground">
              PRINCIPLE · AI & Workflows
            </span>
          </div>
          <p className="text-title font-semibold">Agents add. You review.</p>
          <p className="text-body-sm text-muted-foreground">
            Why: one owner per decision. Applies to all agent connections.
          </p>
          <div className="flex gap-2">
            <Badge className="border-foreground font-bold">Rule</Badge>
            <Badge>
              <Check className="text-success" />
              Verified
            </Badge>
          </div>
        </HoverCardContent>
      </HoverCard>{" "}
      for write limits.
    </p>
  ),
};
export const Previewed: Story = {
  ...Principle,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(
      canvas.getByRole("link", { name: "Agents add. You review." })
    );
    await expect(
      await screen.findByText(
        "Why: one owner per decision. Applies to all agent connections."
      )
    ).toBeVisible();
  },
};
