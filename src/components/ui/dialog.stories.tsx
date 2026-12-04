import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link2, Plus } from "lucide-react";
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

import { Field, FieldGroup, FieldLabel } from "./field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "./input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

const CaptureDialog = () => (
  <Dialog>
    <DialogTrigger render={<Button variant="outline" size="sm" />}>
      Open dialog
    </DialogTrigger>
    <DialogContent className="max-w-[460px] gap-5 sm:max-w-[460px]">
      <div className="flex flex-col gap-1 pr-8">
        <DialogTitle>Capture to Inbox</DialogTitle>
        <DialogDescription className="text-body-sm">
          Save first. Add the reason now or later.
        </DialogDescription>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-dialog-source">Source</Label>
        <Input
          id="ds-dialog-source"
          defaultValue="github.com/acme/web/pull/412"
          className="font-mono text-mono"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-dialog-reason">Why it is useful</Label>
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

export const CaptureForm: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>
        Open capture form
      </DialogTrigger>
      <DialogContent className="sm:max-w-[560px]">
        <DialogTitle>Capture</DialogTitle>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="capture-source">Source URL</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <Link2 className="size-3.5" />
              </InputGroupAddon>
              <InputGroupInput
                id="capture-source"
                defaultValue="https://ui.shadcn.com/docs/components/select"
                className="font-mono"
              />
            </InputGroup>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="capture-title">Title</FieldLabel>
              <Input id="capture-title" defaultValue="shadcn/ui · Select" />
            </Field>
            <Field>
              <FieldLabel id="capture-space">Space</FieldLabel>
              <Select
                defaultValue="Engineering / UI"
                items={[
                  { value: "Engineering / UI", label: "Engineering / UI" },
                  { value: "Design / Type", label: "Design / Type" },
                ]}
              >
                <SelectTrigger
                  aria-labelledby="capture-space"
                  className="w-full"
                >
                  <SelectValue>
                    {(value: string) => (
                      <>
                        <span
                          aria-hidden="true"
                          className={
                            value.startsWith("Engineering")
                              ? "size-2 rounded-[2px] bg-space-cornflower"
                              : "size-2 rounded-[2px] bg-space-orchid"
                          }
                        />
                        {value}
                      </>
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Engineering / UI">
                    Engineering / UI
                  </SelectItem>
                  <SelectItem value="Design / Type">Design / Type</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="capture-note">
              Why it matters{" "}
              <span className="font-normal text-subtle-foreground">
                optional
              </span>
            </FieldLabel>
            <Textarea
              id="capture-note"
              defaultValue="Reference for listbox keyboard handling."
            />
          </Field>
        </FieldGroup>
        <div className="flex justify-end gap-2">
          <DialogClose render={<Button variant="outline" size="lg" />}>
            Cancel
          </DialogClose>
          <DialogClose render={<Button size="lg" />}>
            <Plus />
            Capture
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  ),
};

export const CaptureFormOpened: Story = {
  ...CaptureForm,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Open capture form" })
    );
    await expect(
      await screen.findByRole("dialog", { name: "Capture" })
    ).toBeVisible();
  },
};
