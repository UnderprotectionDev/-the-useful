import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { toast } from "./toast";

const meta = { title: "Components/Toast" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Undo: Story = {
  render: () => (
    <Button
      variant="outline"
      onClick={() => {
        const id = toast.add({
          title: "Moved 2 Items to Trash",
          // Undo toasts stay 8s; plain confirmations use the 4s default.
          timeout: 8000,
          actionProps: {
            children: "Undo",
            onClick: () => {
              toast.close(id);
              toast.add({ title: "Restored 2 Items" });
            },
          },
        });
      }}
    >
      Show undo toast
    </Button>
  ),
};
export const Confirmation: Story = {
  render: () => (
    <Button
      variant="outline"
      onClick={() => {
        toast.add({ title: "Marked as reviewed", timeout: 4000 });
      }}
    >
      Show confirmation
    </Button>
  ),
};
export const Error: Story = {
  render: () => (
    <Button
      variant="outline"
      onClick={() => {
        toast.add({
          title: "Could not fetch source",
          description: "The Item is saved without a preview.",
          type: "error",
        });
      }}
    >
      Show error
    </Button>
  ),
};
// Toasts must never cover a modal's actions: they sit below dialogs.
export const OverDialog: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>
        Open dialog
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Save Item</DialogTitle>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => {
              toast.add({ title: "Saved Item" });
            }}
          >
            Show toast
          </Button>
          <DialogClose render={<Button />}>Done</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  ),
};
