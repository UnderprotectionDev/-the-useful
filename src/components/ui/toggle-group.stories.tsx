import type { Meta, StoryObj } from "@storybook/react-vite";
import { Eye, LayoutGrid, List } from "lucide-react";
import { useState } from "react";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const groupTrack = "rounded-md p-0.5 inset-ring-1 inset-ring-border";

const groupItem =
  "gap-1.5 px-2.5 text-muted-foreground aria-pressed:text-foreground [&_svg:not([class*='size-'])]:size-3.5";

const segments = [
  { value: "grid", label: "Grid", icon: <LayoutGrid /> },
  { value: "list", label: "List", icon: <List /> },
  { value: "compact", label: "Compact", icon: null },
] as const;

const SegmentedGroup = () => {
  const [value, setValue] = useState<string[]>(["grid"]);
  return (
    <ToggleGroup
      aria-label="Density"
      spacing={0.5}
      className={groupTrack}
      value={value}
      onValueChange={(next) => {
        // Single select: one density, never empty.
        if (next.length > 0) {
          setValue(next);
        }
      }}
    >
      {segments.map((segment) => (
        <ToggleGroupItem
          key={segment.value}
          value={segment.value}
          className={groupItem}
        >
          {segment.icon}
          {segment.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
};

const ViewToggleGroup = () => {
  const [value, setValue] = useState<string[]>(["grid"]);
  return (
    <ToggleGroup
      aria-label="View"
      spacing={0.5}
      className={groupTrack}
      value={value}
      onValueChange={(next) => {
        // Single select for view switching: one value, never empty.
        if (next.length > 0) {
          setValue(next);
        }
      }}
    >
      <ToggleGroupItem value="grid" className={groupItem}>
        <LayoutGrid />
        Grid
      </ToggleGroupItem>
      <ToggleGroupItem value="list" className={groupItem}>
        <List />
        List
      </ToggleGroupItem>
      <ToggleGroupItem value="preview" className={groupItem}>
        <Eye />
        Preview
      </ToggleGroupItem>
    </ToggleGroup>
  );
};

const meta = {
  title: "Components/Toggle Group",
  component: ToggleGroup,
  argTypes: {
    variant: {
      description: "Surface style of every item.",
      control: false,
      table: {
        type: { summary: '"default" | "outline"' },
        defaultValue: { summary: '"default"' },
      },
    },
    size: {
      description: "Control height of every item.",
      control: false,
      table: {
        type: { summary: '"default" | "sm" | "lg"' },
        defaultValue: { summary: '"default"' },
      },
    },
    orientation: {
      description: "Layout and arrow-key direction.",
      control: false,
      table: {
        type: { summary: '"horizontal" | "vertical"' },
        defaultValue: { summary: '"horizontal"' },
      },
    },
  },
} satisfies Meta<typeof ToggleGroup>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Density: Story = { render: () => <SegmentedGroup /> };
export const View: Story = { render: () => <ViewToggleGroup /> };
