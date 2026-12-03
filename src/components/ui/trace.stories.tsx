import type { Meta, StoryObj } from "@storybook/react-vite";

import { Trace, TraceLine, TraceTitle, TraceDescription } from "./trace";

const meta = {
  title: "Components/Trace",
  component: Trace,
} satisfies Meta<typeof Trace>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Steps: Story = {
  render: () => (
    <Trace>
      <TraceLine>
        <TraceTitle>Reading source</TraceTitle>
        <TraceDescription>Completed</TraceDescription>
      </TraceLine>
      <TraceLine>
        <TraceTitle>Review proposal</TraceTitle>
        <TraceDescription>Waiting for owner</TraceDescription>
      </TraceLine>
    </Trace>
  ),
};
