import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen } from "storybook/test";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

const meta = {
  title: "Components/Select",
  render: () => (
    <Select
      defaultValue="engineering"
      items={[
        { value: "engineering", label: "Engineering" },
        { value: "design", label: "Design" },
      ]}
    >
      <SelectTrigger aria-label="Collection">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="engineering">Engineering</SelectItem>
        <SelectItem value="design">Design</SelectItem>
      </SelectContent>
    </Select>
  ),
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Collection" }));
    await expect(
      await screen.findByRole("option", { name: "Design" })
    ).toBeVisible();
  },
};
