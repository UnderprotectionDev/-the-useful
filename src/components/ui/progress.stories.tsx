import type { Meta, StoryObj } from "@storybook/react-vite";

import { Progress, ProgressLabel, ProgressValue } from "./progress";
import { Spinner } from "./spinner";

const meta = {
  title: "Components/Progress",
  component: Progress,
  args: { value: 75 },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Syncing: Story = {
  render: () => (
    <Progress value={186} max={248} className="max-w-reading">
      <ProgressLabel>Syncing Library</ProgressLabel>
      <ProgressValue>{(_, value) => `${value ?? 0} / 248`}</ProgressValue>
    </Progress>
  ),
};
export const Indeterminate: Story = {
  render: () => (
    <Progress value={null} className="max-w-sm">
      <ProgressLabel className="flex items-center gap-2">
        <Spinner aria-hidden="true" />
        Uploading files
      </ProgressLabel>
    </Progress>
  ),
};

export const Importing: Story = {
  render: () => (
    <Progress value={42} className="max-w-reading">
      <ProgressLabel>Importing your Raindrop export</ProgressLabel>
      <ProgressValue />
    </Progress>
  ),
};

export const Verification: Story = {
  render: () => (
    <Progress
      value={21}
      max={27}
      aria-valuetext="21 verified, 6 need reverification"
      className="max-w-reading [&_[data-slot=progress-track]]:bg-ring"
    >
      <ProgressLabel>Engineering · verified</ProgressLabel>
      <ProgressValue>
        {(_, value) => (
          <>
            <span>{value} ok</span>{" "}
            <span className="text-warning">{27 - (value ?? 0)}</span> reverify
          </>
        )}
      </ProgressValue>
    </Progress>
  ),
};
