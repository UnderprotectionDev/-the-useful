import type { Meta, StoryObj } from "@storybook/react-vite";

import { Skeleton } from "./skeleton";

const meta = {
  title: "Components/Skeleton",
  component: Skeleton,
} satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Loading: Story = {
  render: () => (
    // Matches the gallery card geometry: 268px wide with a 120px preview.
    <div aria-busy="true" className="flex flex-wrap gap-4">
      {[0, 1].map((card) => (
        <div
          key={card}
          className="flex w-[268px] flex-col gap-3 rounded-md border p-3"
        >
          <Skeleton className="h-[120px] w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  ),
};
