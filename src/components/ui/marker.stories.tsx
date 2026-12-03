import type { Meta, StoryObj } from "@storybook/react-vite";

import { Marker, MarkerContent } from "./marker";

const meta = {
  title: "Components/Marker",
  component: Marker,
  argTypes: {
    variant: {
      description: "Marker style.",
      control: false,
      table: {
        type: { summary: '"default" | "separator" | "border"' },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Marker>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Separator: Story = {
  render: () => (
    <Marker variant="separator">
      <MarkerContent>Today</MarkerContent>
    </Marker>
  ),
};
