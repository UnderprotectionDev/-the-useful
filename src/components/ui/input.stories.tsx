import type { Meta, StoryObj } from "@storybook/react-vite";

import { Input } from "./input";

const meta = {
  title: "Components/Input",
  component: Input,
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Input aria-label="Source URL" placeholder="https://example.com" />
  ),
};
export const Filled: Story = {
  render: () => (
    <Input aria-label="Source URL" defaultValue="https://example.com" />
  ),
};
export const Invalid: Story = {
  render: () => (
    <Input
      aria-label="Source URL"
      aria-invalid
      defaultValue="htps://example.com"
    />
  ),
};
export const ReadOnly: Story = {
  render: () => (
    <Input aria-label="Source URL" readOnly defaultValue="ui.shadcn.com" />
  ),
};
export const Disabled: Story = {
  render: () => (
    <Input
      aria-label="Search your library"
      disabled
      placeholder="Search your library"
    />
  ),
};
