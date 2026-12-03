import type { Meta, StoryObj } from "@storybook/react-vite";

import { Progress, ProgressLabel, ProgressValue } from "./progress";

const meta = {
  title: "Components/Progress",
  component: Progress,
  args: { value: 64 },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Syncing: Story = {
  render: () => (
    <Progress value={64} className="max-w-sm">
      <ProgressLabel>Syncing Library</ProgressLabel>
      <ProgressValue />
    </Progress>
  ),
};
export const Indeterminate: Story = {
  render: () => (
    <Progress value={null} aria-label="Uploading files" className="max-w-sm" />
  ),
};
