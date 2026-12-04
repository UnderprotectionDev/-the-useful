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

export const ListAndDetail: Story = {
  render: () => (
    <div aria-busy="true" className="flex flex-wrap gap-6">
      <div className="flex w-[360px] max-w-full flex-col gap-4 rounded-md border bg-card p-5">
        {["w-1/2", "w-2/5", "w-3/5", "w-1/3"].map((width) => (
          <div key={width} className="flex h-5 items-center gap-2">
            <Skeleton className="size-3.5 shrink-0 rounded-xs" />
            <Skeleton className={`h-2.5 rounded-sm ${width}`} />
            <Skeleton className="ml-auto h-2.5 w-5 rounded-sm" />
          </div>
        ))}
      </div>
      <div className="flex w-[380px] max-w-full flex-col gap-3 rounded-md border bg-card p-5">
        <Skeleton className="h-2.5 w-1/3 rounded-sm" />
        <Skeleton className="h-5 w-2/3 rounded-sm" />
        <Skeleton className="h-2.5 w-full rounded-sm" />
        <Skeleton className="h-2.5 w-4/5 rounded-sm" />
        <Skeleton className="h-14 w-full rounded-sm" />
      </div>
    </div>
  ),
};
