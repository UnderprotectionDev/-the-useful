import type { Meta, StoryObj } from "@storybook/react-vite";

import { Textarea } from "./textarea";

const meta = {
  title: "Components/Textarea",
  component: Textarea,
} satisfies Meta<typeof Textarea>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Textarea
      aria-label="Why it is useful"
      placeholder="One sentence is enough."
    />
  ),
};
export const Invalid: Story = {
  render: () => (
    <Textarea aria-label="Note" aria-invalid defaultValue="Missing source" />
  ),
};
export const ReadOnly: Story = {
  render: () => (
    <Textarea
      aria-label="Note"
      readOnly
      defaultValue="Use this over the old menu crumbs."
    />
  ),
};
export const Disabled: Story = {
  render: () => (
    <Textarea
      aria-label="Note"
      disabled
      placeholder="One sentence is enough."
    />
  ),
};
