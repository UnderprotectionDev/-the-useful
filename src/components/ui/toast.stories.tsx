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
          type: "trash",
          // Toasts with an action stay 8s; plain confirmations use the 4s default.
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
        toast.add({
          title: "Marked as reviewed",
          description:
            "review-pr is now Reviewed. Agents can no longer revise it.",
          type: "success",
        });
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
          // Errors persist until dismissed.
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

export const Copied: Story = {
  render: () => (
    <Button
      variant="outline"
      onClick={() => {
        toast.add({
          title: "Copied review-pr for agent",
          type: "copy",
          description: "3.2 KB",
        });
      }}
    >
      Copy for agent
    </Button>
  ),
};
