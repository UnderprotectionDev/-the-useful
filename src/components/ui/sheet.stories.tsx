import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { expect, screen, waitFor } from "storybook/test";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const inspectorRows: { label: string; value: ReactNode }[] = [
  { label: "Stance", value: <Badge>Rule</Badge> },
  { label: "Maturity", value: <span className="text-body-sm">Reviewed</span> },
  {
    label: "Validity",
    value: (
      <span className="flex items-center gap-1.5 text-body-sm">
        <Check className="size-3.5 text-success" />
        Verified
      </span>
    ),
  },
  {
    label: "Collection",
    value: (
      <span className="flex items-center gap-1.5 text-body-sm">
        <span className="size-3.5 shrink-0 rounded-xs bg-space-mint" />
        AI &amp; Workflows / Skills
      </span>
    ),
  },
  {
    label: "Origin",
    value: <span className="text-body-sm">Codex · created and revised r2</span>,
  },
  {
    label: "Last verified",
    value: <span className="font-mono text-mono">2026-11-28</span>,
  },
  {
    label: "Files",
    value: <span className="font-mono text-mono">SKILL.md + 2</span>,
  },
];

const InspectorRows = () => (
  <dl className="flex flex-col px-5 py-2">
    {inspectorRows.map((row) => (
      <div key={row.label} className="flex h-9 items-center">
        <dt className="w-[120px] shrink-0 text-body-sm text-subtle-foreground">
          {row.label}
        </dt>
        <dd className="min-w-0">{row.value}</dd>
      </div>
    ))}
  </dl>
);

const ItemSheet = () => (
  <Sheet>
    <SheetTrigger render={<Button variant="outline" size="sm" />}>
      Open sheet
    </SheetTrigger>
    <SheetContent className="gap-0 data-[side=right]:w-[380px] data-[side=right]:max-w-[90vw] data-[side=right]:sm:max-w-[380px]">
      <div className="flex flex-col gap-1 px-5 pt-5 pb-4">
        <SheetDescription className="font-mono text-mono-sm text-subtle-foreground">
          SKILL · AI &amp; Workflows
        </SheetDescription>
        <SheetTitle className="text-title font-bold">review-pr</SheetTitle>
      </div>
      <InspectorRows />
    </SheetContent>
  </Sheet>
);

const meta = {
  title: "Components/Sheet",
  component: Sheet,
} satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Inspector: Story = { render: () => <ItemSheet /> };

export const Opened: Story = {
  ...Inspector,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open sheet" }));
    await waitFor(async () => {
      await expect(screen.getByRole("dialog")).toBeVisible();
    });
  },
};
