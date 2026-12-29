import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { SearchSuccessorLine } from "./search-successor-line";

const meta = {
  title: "Search/Successor line",
  component: SearchSuccessorLine,
  args: { title: "Five lives per run", count: 1 },
} satisfies Meta<typeof SearchSuccessorLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Search: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("Superseded by Five lives per run", { exact: true })
    ).toBeVisible();
  },
};

export const NarrowPalette: Story = {
  args: { compact: true, title: "Unbroken".repeat(30), count: 4 },
  decorators: [
    (Story) => (
      <div className="w-60 rounded-sm bg-popover px-3 py-2">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const count = canvas.getByText("and 3 more");
    await expect(count).toBeVisible();
    const line = count.parentElement;
    if (line === null) {
      throw new Error("Missing successor line");
    }
    await expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
  },
};
