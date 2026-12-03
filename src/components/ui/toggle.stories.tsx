import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pin } from "lucide-react";
import { useState } from "react";

import { Toggle } from "@/components/ui/toggle";

const toggleLook =
  "gap-1.5 px-2.5 text-muted-foreground hover:text-foreground aria-pressed:text-foreground [&_svg:not([class*='size-'])]:size-3.5";

const PinToggle = ({
  defaultPressed = false,
}: {
  defaultPressed?: boolean;
}) => {
  const [pressed, setPressed] = useState(defaultPressed);
  return (
    <Toggle
      pressed={pressed}
      onPressedChange={setPressed}
      className={toggleLook}
    >
      <Pin />
      {pressed ? "Pinned" : "Pin"}
    </Toggle>
  );
};

const meta = {
  title: "Components/Toggle",
  component: Toggle,
  argTypes: {
    variant: {
      description: "Surface style.",
      control: false,
      table: {
        type: { summary: '"default" | "outline"' },
        defaultValue: { summary: '"default"' },
      },
    },
    size: {
      description: "Control height.",
      control: false,
      table: {
        type: { summary: '"default" | "sm" | "lg"' },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Toggle>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { render: () => <PinToggle /> };
export const Selected: Story = { render: () => <PinToggle defaultPressed /> };
