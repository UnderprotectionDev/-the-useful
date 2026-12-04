import type { Meta, StoryObj } from "@storybook/react-vite";

import { Input } from "./input";
import { Label } from "./label";

const meta = {
  title: "Components/Label",
  component: Label,
} satisfies Meta<typeof Label>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Required: Story = {
  render: () => (
    <div className="flex max-w-xs flex-col gap-2">
      <Label htmlFor="source-url">Source URL</Label>
      <Input id="source-url" required />
    </div>
  ),
};

export const Variations: Story = {
  render: () => (
    <div className="flex max-w-xs flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-label-source">Source URL</Label>
        <Input id="ds-label-source" placeholder="https://" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-label-note">
          Note{" "}
          <span className="font-normal text-subtle-foreground">optional</span>
        </Label>
        <Input id="ds-label-note" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-label-space">
          Space <span className="text-muted-foreground">*</span>
        </Label>
        <Input id="ds-label-space" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-label-locked" className="opacity-disabled">
          Locked by agent
        </Label>
        <Input id="ds-label-locked" disabled placeholder="Locked" />
      </div>
    </div>
  ),
};
