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
    <p className="text-body-sm text-muted-foreground">
      Keyboard reference: press <Kbd>Esc</Kbd> to close a dialog without saving.
    </p>
  ),
};
