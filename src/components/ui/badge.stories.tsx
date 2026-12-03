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
export const Types: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {["Reference", "Recipe", "Reusable Part", "Principle", "Note"].map(
        (type) => (
          <Badge key={type}>{type}</Badge>
        )
      )}
    </div>
  ),
};
