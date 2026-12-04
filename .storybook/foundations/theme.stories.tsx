import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Info, TriangleAlert, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

const roles = [
  "background",
  "sidebar",
  "card",
  "popover",
  "accent",
  "selection",
  "highlight",
  "foreground",
  "muted-foreground",
  "border",
  "border-raised",
  "primary",
  "primary-foreground",
  "focus-ring",
  "link",
  "success",
  "warning",
  "destructive",
  "info",
  "space-orchid",
  "space-cornflower",
  "space-mint",
  "code",
  "diff-added",
  "diff-removed",
];

const ColorRoles = () => (
  <div className="flex flex-col gap-6">
    <h1 className="text-h1 font-semibold">Color roles</h1>
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {roles.map((role) => (
        <div key={role} className="min-w-0">
          <div
            className="h-12 rounded-md border"
            style={{ backgroundColor: `var(--${role})` }}
          />
          <p className="mt-1 font-mono text-caption wrap-anywhere">--{role}</p>
          <p className="font-mono text-caption text-muted-foreground">
            {getComputedStyle(document.documentElement)
              .getPropertyValue(`--${role}`)
              .trim()}
          </p>
        </div>
      ))}
    </div>
    <div className="flex flex-wrap gap-4">
      <span className="flex items-center gap-2">
        <Check className="text-success" />
        Verified
      </span>
      <span className="flex items-center gap-2">
        <TriangleAlert className="text-warning" />
        Needs reverification
      </span>
      <span className="flex items-center gap-2">
        <XCircle className="text-destructive" />
        Failed
      </span>
      <span className="flex items-center gap-2">
        <Info className="text-info" />
        Information
      </span>
    </div>
  </div>
);

const meta = { title: "Foundations/Theme" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Colors: Story = { render: () => <ColorRoles /> };
export const Typography: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-4 wrap-anywhere">
      <p className="text-display font-heavy">Keep the useful parts</p>
      <h1 className="text-h1 font-bold">Library</h1>
      <h2 className="text-h2 font-semibold">Engagement patterns</h2>
      <p className="text-title">Accessible breadcrumb</p>
      <p className="text-body">Body copy · Çok dilli içerik · 日本語</p>
      <p className="text-label">Label · Source</p>
      <p className="text-caption text-subtle-foreground">Caption · Reviewed</p>
      <code>retryWithBackoff()</code>
      <p className="font-mono text-mono">
        https://example.com/engineering/navigation/breadcrumb.test.tsx
      </p>
    </div>
  ),
};
export const Spacing: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <h1 className="text-h1">Spacing, density and shape</h1>
      <div className="flex flex-wrap items-end gap-4">
        {["w-1", "w-2", "w-3", "w-4", "w-5", "w-6", "w-8", "w-12", "w-16"].map(
          (size) => (
            <div key={size}>
              <div className={`h-8 bg-muted-foreground ${size}`} />
              <p className="text-caption">{size}</p>
            </div>
          )
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Button size="sm" variant="outline">
          Small
        </Button>
        <Button variant="outline">Default</Button>
        <Button size="lg">Save Item</Button>
      </div>
      <div className="flex flex-wrap gap-3">
        {[
          "rounded-xs",
          "rounded-sm",
          "rounded-md",
          "rounded-lg",
          "rounded-xl",
          "rounded-full",
        ].map((radius) => (
          <div
            key={radius}
            className={`grid size-20 place-items-center border bg-card text-caption ${radius}`}
          >
            {radius}
          </div>
        ))}
      </div>
    </div>
  ),
};
export const Motion: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <h1 className="text-h1">Icons and motion</h1>
      <p className="text-muted-foreground">
        Hover or press to see the live transition. Reduced motion is respected
        by the base stylesheet.
      </p>
      <Button className="w-fit">Save Item</Button>
      <div className="flex items-center gap-3">
        <Check />
        <TriangleAlert />
        <Info />
        <XCircle />
      </div>
      <p className="font-mono text-caption">
        --duration-fast:{" "}
        {getComputedStyle(document.documentElement).getPropertyValue(
          "--duration-fast"
        )}
      </p>
    </div>
  ),
};
export const Interaction: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-4">
      <h1 className="text-h1">Interaction</h1>
      <p className="text-muted-foreground">
        Tab in reading order. Hover selection controls to see the neutral border
        and soft halo.
      </p>
      <Input aria-label="Source URL" placeholder="Source URL" />
      <label className="flex items-center gap-2">
        <Checkbox /> Include related Items
      </label>
      <div className="flex items-center gap-2">
        <Button variant="outline">Cancel</Button>
        <Button>Save</Button>
      </div>
    </div>
  ),
};
