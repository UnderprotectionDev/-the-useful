import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, TriangleAlert } from "lucide-react";

import { Badge } from "./badge";

const meta = {
  title: "Components/Badge",
  component: Badge,
  argTypes: {
    variant: {
      description:
        "Visual style. Pair `destructive` with an icon, not red text.",
      control: false,
      table: {
        type: {
          summary:
            '"default" | "secondary" | "destructive" | "outline" | "ghost" | "link"',
        },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;
export const States: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge>Raw</Badge>
      <Badge>Reviewed</Badge>
      <Badge>
        <Check className="text-success" />
        Verified
      </Badge>
      <Badge>
        <TriangleAlert className="text-warning" />
        Needs reverification
      </Badge>
      <Badge>Deprecated</Badge>
      <Badge>Archived</Badge>
      <Badge>Trashed</Badge>
    </div>
  ),
};
// Item type is metadata, not status: plain muted text, never a Badge.
export const Types: Story = {
  render: () => (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {["Reference", "Recipe", "Reusable Part", "Principle", "Note"].map(
        (type) => (
          <span key={type} className="text-label text-muted-foreground">
            {type}
          </span>
        )
      )}
    </div>
  ),
};
// Stance is an outline pill; Rule is the only one with a foreground border.
export const Stances: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {["Unspecified", "Inspiration", "Preference", "Alternative", "Avoid"].map(
        (stance) => (
          <Badge key={stance}>{stance}</Badge>
        )
      )}
      <Badge className="border-foreground">Rule</Badge>
    </div>
  ),
};
// Amber only on counts that need the owner; every other count stays grey.
export const Counts: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-6 text-label">
      <span className="flex items-center gap-2">
        Needs reverification
        <span className="rounded-full bg-warning px-1.5 font-mono text-mono-sm font-semibold text-warning-foreground">
          3
        </span>
      </span>
      <span className="flex items-center gap-2">
        Inbox
        <span className="font-mono text-mono-sm text-subtle-foreground">
          12
        </span>
      </span>
    </div>
  ),
};
