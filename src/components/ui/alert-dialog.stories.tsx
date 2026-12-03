import type { Meta, StoryObj } from "@storybook/react-vite";
import { Trash } from "lucide-react";
import { useState } from "react";
import type { ElementType, ReactNode } from "react";
import { expect, screen } from "storybook/test";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

const TrashAlertDialog = () => {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
        Open alert dialog
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-[420px] gap-5 data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-[420px]">
        <TrashAlertBody
          Title={AlertDialogTitle}
          Description={AlertDialogDescription}
        />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive-solid"
            size="lg"
            onClick={() => {
              setOpen(false);
            }}
          >
            <Trash />
            Move to Trash
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const trashTitle = "Move 2 Items to Trash?";

const trashDescription =
  "review-pr and AGENTS.md starter leave the Library. Agents lose access now. You can restore them from Trash for 30 days.";

const TrashAlertBody = ({
  Title = "p",
  Description = "p",
}: {
  Title?: ElementType<{ className?: string; children?: ReactNode }>;
  Description?: ElementType<{ className?: string; children?: ReactNode }>;
}) => (
  <div className="flex items-start gap-3.5">
    <div className="flex size-9 shrink-0 items-center justify-center rounded-md border-[1.5px] border-destructive">
      <Trash className="size-4 text-destructive" />
    </div>
    <div className="flex min-w-0 flex-col gap-1.5">
      <Title className="text-title font-bold">{trashTitle}</Title>
      <Description className="text-body-sm text-pretty text-muted-foreground">
        {trashDescription}
      </Description>
    </div>
  </div>
);

const meta = {
  title: "Components/Alert Dialog",
  component: AlertDialog,
} satisfies Meta<typeof AlertDialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Confirmation: Story = { render: () => <TrashAlertDialog /> };

export const Opened: Story = {
  ...Confirmation,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Open alert dialog" })
    );
    await expect(await screen.findByRole("alertdialog")).toBeVisible();
  },
};
