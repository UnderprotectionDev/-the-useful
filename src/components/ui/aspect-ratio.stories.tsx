import type { Meta, StoryObj } from "@storybook/react-vite";

import { AspectRatio } from "./aspect-ratio";

const meta = {
  title: "Components/Aspect Ratio",
  component: AspectRatio,
  args: { ratio: 16 / 9 },
} satisfies Meta<typeof AspectRatio>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Preview: Story = {
  render: () => (
    <div className="w-full max-w-sm">
      <AspectRatio
        ratio={16 / 9}
        className="grid place-items-center rounded-md border bg-card"
      >
        inbox-empty.png · 16:9
      </AspectRatio>
    </div>
  ),
};
