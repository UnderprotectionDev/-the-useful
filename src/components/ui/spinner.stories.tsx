import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import { Spinner } from "./spinner";

const meta = {
  title: "Components/Spinner",
  component: Spinner,
} satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Loading: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-6">
      <div className="flex items-center gap-4" aria-label="Spinner sizes">
        <Spinner className="size-3" />
        <Spinner className="size-4" />
        <Spinner className="size-6" />
      </div>
      <Button disabled aria-busy="true">
        <Spinner /> Saving Item
      </Button>
      <div className="flex h-8 w-72 max-w-full items-center gap-2 rounded-sm border bg-card px-3 text-label text-muted-foreground">
        <Spinner /> Searching Library
      </div>
    </div>
  ),
};
