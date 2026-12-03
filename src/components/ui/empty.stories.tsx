import type { Meta, StoryObj } from "@storybook/react-vite";
import { Inbox } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const quietOutline = "bg-transparent inset-ring-border-raised";

const EmptyStates = () => (
  <div className="@container w-full max-w-[820px]">
    <div className="grid gap-5 @2xl:grid-cols-2">
      <Empty className="h-60 flex-none gap-2.5 rounded-md border border-dashed border-border-raised p-4">
        <EmptyHeader className="gap-2.5">
          <EmptyMedia
            variant="icon"
            className="mb-0 size-10 rounded-md bg-accent text-muted-foreground [&_svg:not([class*='size-'])]:size-[18px]"
          >
            <Inbox />
          </EmptyMedia>
          <EmptyTitle className="text-title font-semibold tracking-normal">
            Inbox is clear
          </EmptyTitle>
          <EmptyDescription className="max-w-70 text-body-sm">
            New captures and agent proposals land here until you file them.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="mt-1">
          <Button variant="outline" className={quietOutline}>
            Capture from clipboard
          </Button>
        </EmptyContent>
      </Empty>
      <Empty className="h-60 flex-none gap-2.5 rounded-md border border-dashed border-border-raised p-4">
        <EmptyHeader className="gap-2.5">
          <EmptyTitle className="text-title font-semibold tracking-normal">
            No parts match “toast undo”
          </EmptyTitle>
          <EmptyDescription className="max-w-75 text-body-sm">
            Archived Items are hidden. Search them too, or clear the Engineering
            filter.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="mt-1 flex-row justify-center gap-2">
          <Button variant="outline" className={quietOutline}>
            Include Archived
          </Button>
          <Button variant="ghost" className="text-muted-foreground">
            Clear filter
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  </div>
);

const meta = {
  title: "Components/Empty",
  component: Empty,
} satisfies Meta<typeof Empty>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Examples: Story = { render: () => <EmptyStates /> };
