import type { Meta, StoryObj } from "@storybook/react-vite";

import { Avatar, AvatarFallback, AvatarGroup } from "./avatar";

const meta = {
  title: "Components/Avatar",
  component: Avatar,
  argTypes: {
    size: {
      description: "Diameter: 24, 32 or 40px.",
      control: false,
      table: {
        type: { summary: '"default" | "sm" | "lg"' },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const OwnerAndAgents: Story = {
  render: () => (
    <AvatarGroup>
      <Avatar size="lg">
        <AvatarFallback variant="owner">MD</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>cx</AvatarFallback>
      </Avatar>
      <Avatar size="sm">
        <AvatarFallback>cc</AvatarFallback>
      </Avatar>
    </AvatarGroup>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-end gap-8">
      <div className="flex flex-col items-center gap-2">
        <Avatar size="lg">
          <AvatarFallback variant="owner">MD</AvatarFallback>
        </Avatar>
        <span className="font-mono text-mono-sm text-subtle-foreground">
          You · 40
        </span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Avatar>
          <AvatarFallback>cx</AvatarFallback>
        </Avatar>
        <span className="font-mono text-mono-sm text-subtle-foreground">
          Codex · 32
        </span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Avatar size="sm">
          <AvatarFallback>cc</AvatarFallback>
        </Avatar>
        <span className="font-mono text-mono-sm text-subtle-foreground">
          Claude Code · 24
        </span>
      </div>
    </div>
  ),
};
