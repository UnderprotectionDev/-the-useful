import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import { Label } from "./label";
import { Popover, PopoverTrigger, PopoverContent } from "./popover";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const stances = [
  "Unspecified",
  "Inspiration",
  "Preference",
  "Rule",
  "Alternative",
  "Avoid",
];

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
        <RadioGroup aria-label="Stance" defaultValue="Rule">
          {stances.map((stance) => (
            <div key={stance} className="flex items-center gap-2">
              <RadioGroupItem value={stance} id={`stance-${stance}`} />
              <Label htmlFor={`stance-${stance}`}>{stance}</Label>
            </div>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  ),
};
