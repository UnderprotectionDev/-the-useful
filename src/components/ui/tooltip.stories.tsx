import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, Ellipsis, Download } from "lucide-react";
import { expect, screen } from "storybook/test";

import { Button } from "./button";
import { Tooltip, TooltipTrigger, TooltipContent } from "./tooltip";

const meta = {
  title: "Components/Tooltip",
  component: Tooltip,
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Icon: Story = {
  render: () => (
    <div className="flex items-center gap-2 pt-12">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="outline" size="icon" aria-label="Copy for agent" />
          }
        >
          <Copy />
        </TooltipTrigger>
        <TooltipContent>Copy for agent</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="outline" size="icon" aria-label="Download files" />
          }
        >
          <Download />
        </TooltipTrigger>
        <TooltipContent>Download files</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="outline" size="icon" aria-label="More actions" />
          }
        >
          <Ellipsis />
        </TooltipTrigger>
        <TooltipContent>More actions</TooltipContent>
      </Tooltip>
    </div>
  ),
};

export const Hovered: Story = {
  ...Icon,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(
      canvas.getByRole("button", { name: "Download files" })
    );
    await expect(await screen.findByText("Download files")).toBeVisible();
  },
};
