import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen } from "storybook/test";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";

const copyOptions = [
  { id: "ds-copy-files", label: "SKILL.md and 2 files", size: 3.2 },
  { id: "ds-copy-note", label: "Your note and validity conditions", size: 0.4 },
] as const;

const CopyRows = ({
  checked,
  onCheckedChange,
}: {
  checked: Record<string, boolean>;
  onCheckedChange?: (id: string, value: boolean) => void;
}) => (
  <div className="flex flex-col divide-y divide-border-raised rounded-xl border border-border-raised">
    {copyOptions.map((option) => (
      <div key={option.id} className="flex h-10 items-center gap-2.5 px-3">
        <Checkbox
          id={onCheckedChange ? option.id : undefined}
          checked={checked[option.id] ?? false}
          onCheckedChange={(value) => onCheckedChange?.(option.id, value)}
        />
        <Label
          htmlFor={onCheckedChange ? option.id : undefined}
          className="grow text-body-sm font-normal"
        >
          {option.label}
        </Label>
        <span className="font-mono text-mono-sm text-subtle-foreground">
          {option.size.toFixed(1)} KB
        </span>
      </div>
    ))}
  </div>
);

const CopyDrawer = () => {
  const [checked, setChecked] = useState<Record<string, boolean>>({
    "ds-copy-files": true,
  });
  const total = copyOptions.reduce(
    (sum, option) => sum + (checked[option.id] === true ? option.size : 0),
    0
  );
  return (
    <Drawer>
      <DrawerTrigger render={<Button variant="outline" size="sm" />}>
        Open drawer
      </DrawerTrigger>
      <DrawerContent className="mx-auto max-w-[640px] rounded-t-xl border-t-0 shadow-popover">
        <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
          <div className="flex justify-center">
            <div className="h-1 w-10 rounded-full bg-border-badge" />
          </div>
          <div className="flex flex-col gap-1">
            <DrawerTitle>Copy for agent</DrawerTitle>
            <DrawerDescription className="text-body-sm text-balance">
              Choose what the agent receives with review-pr.
            </DrawerDescription>
          </div>
          <CopyRows
            checked={checked}
            onCheckedChange={(id, value) => {
              setChecked((current) => ({ ...current, [id]: value }));
            }}
          />
          <div className="flex gap-2">
            <DrawerClose
              render={<Button variant="outline" size="lg" className="grow" />}
            >
              Cancel
            </DrawerClose>
            <DrawerClose
              render={<Button size="lg" className="grow-2" />}
              disabled={total === 0}
            >
              Copy {total.toFixed(1)} KB
            </DrawerClose>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
};

const meta = {
  title: "Components/Drawer",
  component: Drawer,
} satisfies Meta<typeof Drawer>;
export default meta;
type Story = StoryObj<typeof meta>;
export const CopyOptions: Story = { render: () => <CopyDrawer /> };

export const Opened: Story = {
  ...CopyOptions,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open drawer" }));
    await expect(
      await screen.findByRole("dialog", { name: "Copy for agent" })
    ).toBeVisible();
  },
};
