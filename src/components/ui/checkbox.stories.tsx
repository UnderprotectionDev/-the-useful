import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const StateLabel = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <p
    className={`font-mono text-caption text-subtle-foreground ${className ?? ""}`}
  >
    {children}
  </p>
);
const ContextPanel = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      "flex w-full min-w-0 flex-1 basis-[300px] flex-col rounded-md bg-background",
      className
    )}
  >
    {children}
  </div>
);

const exportCollections = [
  "Engineering / UI",
  "Engineering / Agents",
  "Design / Type",
  "Product / Pricing",
] as const;

const CheckboxInContext = () => {
  const [selected, setSelected] = useState<string[]>([
    "Engineering / UI",
    "Engineering / Agents",
    "Product / Pricing",
  ]);
  const all = selected.length === exportCollections.length;
  const some = selected.length > 0 && !all;
  return (
    <ContextPanel className="gap-3.5 p-5 md:max-w-[360px]">
      <StateLabel>IN CONTEXT · EXPORT</StateLabel>
      <div className="flex items-start gap-2.5">
        <span className="flex pt-px">
          <Checkbox
            id="ds-export-all"
            aria-describedby="ds-export-count"
            checked={all}
            indeterminate={some}
            onCheckedChange={() => {
              setSelected(all ? [] : [...exportCollections]);
            }}
          />
        </span>
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="ds-export-all">All Collections</Label>
          <p
            id="ds-export-count"
            className="font-mono text-mono-sm leading-4 text-subtle-foreground"
          >
            {selected.length} of 5 selected
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-3 pl-[26px]">
        {exportCollections.map((name, index) => (
          <div key={name} className="flex items-center gap-2.5">
            <Checkbox
              id={`ds-export-${index}`}
              checked={selected.includes(name)}
              onCheckedChange={(checked) => {
                setSelected((current) =>
                  checked
                    ? [...current, name]
                    : current.filter((value) => value !== name)
                );
              }}
            />
            <Label htmlFor={`ds-export-${index}`}>{name}</Label>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2.5">
          <Checkbox
            id="ds-export-archived"
            disabled
            aria-describedby="ds-export-archived-hint"
          />
          <span className="flex flex-wrap items-center gap-2.5 opacity-disabled">
            <Label htmlFor="ds-export-archived">Archived</Label>
            <span
              id="ds-export-archived-hint"
              aria-disabled="true"
              className="text-label text-subtle-foreground"
            >
              Restore to export
            </span>
          </span>
        </div>
      </div>
    </ContextPanel>
  );
};

const meta = {
  title: "Components/Checkbox",
  component: Checkbox,
} satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Collections: Story = { render: () => <CheckboxInContext /> };
