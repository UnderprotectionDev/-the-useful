import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen } from "storybook/test";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const CaptureDialog = () => (
  <Dialog>
    <DialogTrigger render={<Button variant="outline" size="sm" />}>
      Open dialog
    </DialogTrigger>
    <DialogContent className="max-w-[460px] gap-5 sm:max-w-[460px]">
      <div className="flex flex-col gap-1 pr-8">
        <DialogTitle className="font-bold">Capture to Inbox</DialogTitle>
        <DialogDescription className="text-body-sm">
          Save first. Add the reason now or later.
        </DialogDescription>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ds-dialog-source" className="font-semibold">
          Source
        </Label>
        <Input
          id="ds-dialog-source"
          defaultValue="github.com/acme/web/pull/412"
          className="font-mono text-mono"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ds-dialog-reason" className="font-semibold">
          Why it is useful
        </Label>
        <Textarea
          id="ds-dialog-reason"
          placeholder="Optional. One sentence is enough."
          className="min-h-16"
        />
      </div>
      <div className="flex justify-end gap-2">
        <DialogClose render={<Button variant="outline" size="lg" />}>
          Cancel
        </DialogClose>
        <DialogClose render={<Button size="lg" />}>Save Item</DialogClose>
      </div>
    </DialogContent>
  </Dialog>
);

const meta = {
  title: "Components/Dialog",
  component: Dialog,
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Capture: Story = { render: () => <CaptureDialog /> };

export const Opened: Story = {
  ...Capture,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open dialog" }));
    await expect(
      await screen.findByRole("dialog", { name: "Capture to Inbox" })
    ).toBeVisible();
  },
};
