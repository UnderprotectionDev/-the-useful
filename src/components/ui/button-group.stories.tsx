import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, Code, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { expect, screen } from "storybook/test";

import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const SplitButton = ({
  variant,
  icon,
  label,
}: {
  variant: "default" | "outline";
  icon: ReactNode;
  label: string;
}) => (
  <ButtonGroup aria-label={label}>
    <Button
      variant={variant}
      className={cn("pr-3 pl-3.5 [&_svg:not([class*='size-'])]:size-3.5")}
    >
      {icon}
      {label}
    </Button>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={variant}
            aria-label={`More ${label} options`}
            className={cn("pr-2.5 pl-2 [&_svg:not([class*='size-'])]:size-3.5")}
          />
        }
      >
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <DropdownMenuItem>
          <Copy />
          {variant === "default" ? "Copy as Markdown" : "Download as ZIP"}
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Code />
          {variant === "default" ? "Copy as JSON" : "Download SKILL.md"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </ButtonGroup>
);

const meta = {
  title: "Components/Button Group",
  component: ButtonGroup,
  argTypes: {
    orientation: {
      description: "Stacking direction of the joined buttons.",
      control: false,
      table: {
        type: { summary: '"horizontal" | "vertical"' },
        defaultValue: { summary: '"horizontal"' },
      },
    },
  },
} satisfies Meta<typeof ButtonGroup>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Split: Story = {
  render: () => (
    <SplitButton variant="default" icon={<Copy />} label="Copy for agent" />
  ),
};

export const OpenMenu: Story = {
  ...Split,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "More Copy for agent options" })
    );
    await expect(
      await screen.findByRole("menuitem", { name: "Copy as Markdown" })
    ).toBeVisible();
  },
};
