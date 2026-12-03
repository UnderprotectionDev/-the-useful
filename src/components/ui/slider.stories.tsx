import type { Meta, StoryObj } from "@storybook/react-vite";

import { Slider } from "./slider";

const meta = {
  title: "Components/Slider",
  component: Slider,
} satisfies Meta<typeof Slider>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Threshold: Story = {
  render: () => (
    <div className="flex max-w-[360px] flex-col gap-3">
      <span id="threshold-label">Similarity threshold</span>
      <Slider aria-labelledby="threshold-label" defaultValue={72} />
    </div>
  ),
};
export const Range: Story = {
  render: () => (
    <div className="flex max-w-[360px] flex-col gap-3">
      <span id="range-label">Captured between</span>
      <Slider aria-labelledby="range-label" defaultValue={[20, 80]} />
    </div>
  ),
};
export const Disabled: Story = {
  render: () => (
    <div className="flex max-w-[360px] flex-col gap-3">
      <span id="disabled-label">Disabled</span>
      <Slider aria-labelledby="disabled-label" disabled defaultValue={72} />
    </div>
  ),
};
