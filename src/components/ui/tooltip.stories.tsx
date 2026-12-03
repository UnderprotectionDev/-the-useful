import type { Meta, StoryObj } from "@storybook/react-vite";
import { Download } from "lucide-react";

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
    <div className="pt-12">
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
    </div>
  ),
};
