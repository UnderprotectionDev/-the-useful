import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import { Label } from "./label";
import { Popover, PopoverTrigger, PopoverContent } from "./popover";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = {
  title: "Components/Popover",
  component: Popover,
} satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Stance: Story = {
  render: () => (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        Stance
      </PopoverTrigger>
      <PopoverContent>
        <p className="text-label font-semibold">
          How agents should treat this Item
        </p>
        <RadioGroup aria-label="Stance" defaultValue="rule">
          <div className="flex items-center gap-2">
            <RadioGroupItem value="rule" id="rule" />
            <Label htmlFor="rule">Rule</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="avoid" id="avoid" />
            <Label htmlFor="avoid">Avoid</Label>
          </div>
        </RadioGroup>
      </PopoverContent>
    </Popover>
  ),
};
