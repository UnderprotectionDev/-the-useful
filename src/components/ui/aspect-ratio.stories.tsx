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
    <div className="flex flex-wrap items-end gap-6">
      {[
        { label: "16:9 · screen", ratio: 16 / 9, width: "w-[400px]" },
        { label: "4:3 · component", ratio: 4 / 3, width: "w-[300px]" },
        { label: "1:1 · icon", ratio: 1, width: "w-[225px]" },
        { label: "9:16 · mobile", ratio: 9 / 16, width: "w-[127px]" },
      ].map(({ label, ratio, width }) => (
        <div key={label} className={`max-w-full ${width}`}>
          <AspectRatio
            ratio={ratio}
            className="flex items-end rounded-md border bg-accent p-3"
          >
            <span className="font-mono text-mono-sm text-muted-foreground">
              {label}
            </span>
          </AspectRatio>
        </div>
      ))}
    </div>
  ),
};
