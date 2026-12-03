import type { Meta, StoryObj } from "@storybook/react-vite";
import { SaveIcon, Trash2 } from "lucide-react";
import { expect } from "storybook/test";

import { Button } from "./button";
import { Spinner } from "./spinner";

const meta = {
  title: "Components/Button",
  component: Button,
  argTypes: {
    variant: {
      description:
        "Visual weight. Solid pink `default` is reserved for the primary action.",
      control: "select",
      options: [
        "default",
        "outline",
        "secondary",
        "ghost",
        "destructive",
        "link",
        "destructive-solid",
      ],
      table: {
        type: {
          summary:
            '"default" | "outline" | "secondary" | "ghost" | "destructive" | "link" | "destructive-solid"',
        },
        defaultValue: { summary: '"default"' },
      },
    },
    size: {
      description: "Control height; `icon*` sizes are square.",
      control: "select",
      options: [
        "default",
        "xs",
        "sm",
        "lg",
        "icon",
        "icon-xs",
        "icon-sm",
        "icon-lg",
      ],
      table: {
        type: {
          summary:
            '"default" | "xs" | "sm" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg"',
        },
        defaultValue: { summary: '"default"' },
      },
    },
  },
  args: { children: "Accept" },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Accept" })).toBeEnabled();
  },
};

export const Large: Story = {
  args: {
    size: "lg",
    children: (
      <>
        <SaveIcon />
        Save to Library
      </>
    ),
  },
};

export const Disabled: Story = { args: { disabled: true } };
export const Outline: Story = {
  args: { variant: "outline", children: "Cancel" },
};

export const Secondary: Story = {
  args: { variant: "secondary", children: "Later" },
};
export const Ghost: Story = { args: { variant: "ghost", children: "Skip" } };
export const Link: Story = {
  args: { variant: "link", children: "Open source" },
};
export const Destructive: Story = {
  args: {
    variant: "destructive",
    children: (
      <>
        <Trash2 />
        Move to Trash
      </>
    ),
  },
};
export const Icon: Story = {
  args: {
    size: "icon",
    variant: "outline",
    "aria-label": "Save Item",
    children: <SaveIcon />,
  },
};
export const Pending: Story = {
  args: {
    disabled: true,
    "aria-busy": true,
    children: (
      <>
        <Spinner aria-hidden="true" />
        Saving…
      </>
    ),
  },
};
