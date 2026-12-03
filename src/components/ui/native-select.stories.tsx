import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  NativeSelect,
  NativeSelectOption,
  NativeSelectOptGroup,
} from "./native-select";

const meta = {
  title: "Components/Native Select",
  component: NativeSelect,
} satisfies Meta<typeof NativeSelect>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Sort: Story = {
  render: () => (
    <NativeSelect aria-label="Sort Items" defaultValue="recent">
      <NativeSelectOptGroup label="Sort">
        <NativeSelectOption value="recent">Recently added</NativeSelectOption>
        <NativeSelectOption value="title">Title</NativeSelectOption>
      </NativeSelectOptGroup>
    </NativeSelect>
  ),
};
export const Disabled: Story = {
  render: () => (
    <NativeSelect aria-label="Collection" disabled>
      <NativeSelectOption>Engineering / UI</NativeSelectOption>
    </NativeSelect>
  ),
};
