import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { expect, screen } from "storybook/test";

import { Button } from "./button";
import { Label } from "./label";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from "./popover";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const stances = [
  ["Unspecified", "No stance yet"],
  ["Inspiration", "Look at it, do not copy it"],
  ["Preference", "Use it unless there is a reason not to"],
  ["Rule", "Always follow it"],
  ["Alternative", "Acceptable substitute for a preferred Item"],
  ["Avoid", "Keep as a counter-example"],
] as const;

const StancePicker = () => {
  const [stance, setStance] = useState("Preference");
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <span className="text-muted-foreground">Stance</span>
        {stance}
        <ChevronDown className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-70 gap-2 p-1.5">
        <PopoverTitle className="px-2 pt-2 text-caption font-normal text-subtle-foreground">
          How agents should treat this Item
        </PopoverTitle>
        <RadioGroup
          aria-label="Stance"
          value={stance}
          onValueChange={setStance}
          className="gap-1"
        >
          {stances.map(([name, description]) => (
            <div
              key={name}
              className="flex items-start gap-2.5 rounded-sm px-2 py-1.5"
            >
              <RadioGroupItem
                value={name}
                id={`stance-${name}`}
                aria-describedby={`stance-${name}-hint`}
              />
              <div className="flex flex-col gap-0.5">
                <Label htmlFor={`stance-${name}`}>{name}</Label>
                <p
                  id={`stance-${name}-hint`}
                  className="text-body-sm text-muted-foreground"
                >
                  {description}
                </p>
              </div>
            </div>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
};
const meta = { title: "Components/Popover", component: Popover } satisfies Meta<
  typeof Popover
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Stance: Story = { render: () => <StancePicker /> };
export const Opened: Story = {
  ...Stance,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /Stance Preference/u })
    );
    await expect(
      await screen.findByRole("radiogroup", { name: "Stance" })
    ).toBeVisible();
  },
};
