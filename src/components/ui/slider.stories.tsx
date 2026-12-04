import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Slider } from "./slider";

const meta = {
  title: "Components/Slider",
  component: Slider,
} satisfies Meta<typeof Slider>;
export default meta;
type Story = StoryObj<typeof meta>;

const ThresholdExample = () => {
  const [value, setValue] = useState(72);
  return (
    <div className="flex max-w-[360px] flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-label">
        <span id="threshold-label">Similarity threshold</span>
        <span className="font-mono text-mono-sm">
          {(value / 100).toFixed(2)}
        </span>
      </div>
      <Slider
        aria-labelledby="threshold-label"
        value={value}
        onValueChange={(next) => {
          if (typeof next === "number") {
            setValue(next);
          }
        }}
      />
    </div>
  );
};
const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const RangeExample = ({ disabled = false }: { disabled?: boolean }) => {
  const [value, setValue] = useState<readonly number[]>([2, 8]);
  return (
    <div className="flex max-w-[360px] flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-label">
        <span id="range-label">
          {disabled ? "Disabled" : "Captured between"}
        </span>
        <span className="font-mono text-mono-sm">
          {months[value[0] ?? 0]} – {months[value[1] ?? 0]}
        </span>
      </div>
      <Slider
        aria-labelledby="range-label"
        min={0}
        max={11}
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          if (typeof next !== "number") {
            setValue(next);
          }
        }}
      />
    </div>
  );
};

export const Threshold: Story = { render: () => <ThresholdExample /> };
export const Range: Story = { render: () => <RangeExample /> };
export const Disabled: Story = { render: () => <RangeExample disabled /> };
