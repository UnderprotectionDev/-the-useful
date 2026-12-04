import type { Meta, StoryObj } from "@storybook/react-vite";

import { HoverCard, HoverCardTrigger, HoverCardContent } from "./hover-card";

const meta = {
  title: "Components/Hover Card",
  component: HoverCard,
} satisfies Meta<typeof HoverCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Principle: Story = {
  render: () => (
    <HoverCard>
      <HoverCardTrigger href="#principle" className="text-link">
        Agents add. You review.
      </HoverCardTrigger>
      <HoverCardContent>
        <p className="font-semibold">One owner per decision</p>
        <p className="text-muted-foreground">
          Applies to all agent connections.
        </p>
      </HoverCardContent>
    </HoverCard>
  ),
};
