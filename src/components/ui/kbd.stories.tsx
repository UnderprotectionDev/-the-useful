import type { Meta, StoryObj } from "@storybook/react-vite";

import { Kbd } from "./kbd";

const meta = {
  title: "Components/Kbd",
  component: Kbd,
} satisfies Meta<typeof Kbd>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Key: Story = {
  render: () => (
    <p>
      Keyboard reference: <Kbd>Escape</Kbd>
    </p>
  ),
};
