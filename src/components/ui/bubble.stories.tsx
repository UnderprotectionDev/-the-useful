import type { Meta, StoryObj } from "@storybook/react-vite";

import { Bubble, BubbleContent } from "./bubble";

const meta = {
  title: "Components/Bubble",
  component: Bubble,
  argTypes: {
    variant: {
      description: "Surface style.",
      control: false,
      table: {
        type: {
          summary:
            '"default" | "secondary" | "muted" | "tinted" | "outline" | "ghost" | "destructive"',
        },
        defaultValue: { summary: '"default"' },
      },
    },
    align: {
      description: "Which side of the thread the bubble sits on.",
      control: false,
      table: {
        type: { summary: '"start" | "end"' },
        defaultValue: { summary: '"start"' },
      },
    },
  },
} satisfies Meta<typeof Bubble>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Note: Story = {
  render: () => (
    <Bubble>
      <BubbleContent>Review this useful part.</BubbleContent>
    </Bubble>
  ),
};
