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
      <Avatar>
        <AvatarFallback variant="owner">MD</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>cx</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>cc</AvatarFallback>
      </Avatar>
    </AvatarGroup>
  ),
};
