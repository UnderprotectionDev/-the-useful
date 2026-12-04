import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Minus, RotateCw } from "lucide-react";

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
          summary: '"default" | "secondary" | "destructive" | "ghost" | "link"',
        },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;
// One row per independent axis. Maturity: a grey dot marks Raw. Validity:
// Unspecified is muted; the icon carries the state.
export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" aria-label="Maturity">
        <Badge>
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-subtle-foreground"
          />
          Raw
        </Badge>
        <Badge>Reviewed</Badge>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Validity">
        <Badge className="text-subtle-foreground">Unspecified</Badge>
        <Badge>
          <Check className="text-success" />
          Verified
        </Badge>
        <Badge>
          <RotateCw className="text-warning" />
          Needs reverification
        </Badge>
        <Badge>
          <Minus className="text-subtle-foreground" />
          <span className="text-muted-foreground line-through">Deprecated</span>
        </Badge>
      </div>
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
// Stance is an outline pill in glossary order; Rule alone gets a foreground
// border and bold text.
const stances = [
  "Unspecified",
  "Inspiration",
  "Preference",
  "Rule",
  "Alternative",
  "Avoid",
];
export const Stances: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {stances.map((stance) =>
        stance === "Rule" ? (
          <Badge key={stance} className="border-foreground font-bold">
            {stance}
          </Badge>
        ) : (
          <Badge
            key={stance}
            className={stance === "Unspecified" ? "text-subtle-foreground" : ""}
          >
            {stance}
          </Badge>
        )
      )}
    </div>
  ),
};
// Amber only on counts that need the owner: a numeral for Needs
// reverification, a filled badge for Unreviewed agent items. Others stay grey.
export const Counts: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-6 text-label">
      <span className="flex items-center gap-2">
        Needs reverification
        <span className="font-mono text-mono-sm text-warning">3</span>
      </span>
      <span className="flex items-center gap-2">
        Unreviewed agent items
        <span className="inline-flex h-[18px] min-w-5 items-center justify-center rounded-full bg-warning px-1.5 font-mono text-mono-sm font-semibold text-warning-foreground">
          2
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

export const Origins: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {["Codex · Raw", "Claude Code · Raw", "You"].map((origin) => (
        <Badge key={origin}>
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-subtle-foreground"
          />
          {origin}
        </Badge>
      ))}
    </div>
  ),
};
