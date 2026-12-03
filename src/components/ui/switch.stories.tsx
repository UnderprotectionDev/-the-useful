import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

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

const switchSettings = [
  {
    id: "agent-read",
    label: "Agent can read this Space",
    hint: "Expose items to MCP clients you have paired.",
    on: true,
    disabled: false,
  },
  {
    id: "clipboard",
    label: "Auto-capture from clipboard",
    hint: "Offer a Capture when you copy a URL.",
    on: false,
    disabled: false,
  },
  {
    id: "sync",
    label: "Sync to cloud",
    hint: "Requires a paid plan.",
    on: false,
    disabled: true,
  },
] as const;

const SwitchInContext = () => (
  <ContextPanel className="px-5 py-1.5 md:max-w-[440px]">
    {switchSettings.map((setting) => (
      <div
        key={setting.id}
        className="flex items-center gap-4 border-b border-divider py-3.5 last:border-b-0"
      >
        <div className="flex flex-1 flex-col gap-0.5">
          {/* Only the label dims; the hint explains why and stays readable. */}
          <Label
            htmlFor={`ds-switch-${setting.id}`}
            className={cn(setting.disabled && "opacity-disabled")}
          >
            {setting.label}
          </Label>
          <p
            id={`ds-switch-${setting.id}-hint`}
            className="text-label text-subtle-foreground"
          >
            {setting.hint}
          </p>
        </div>
        <Switch
          id={`ds-switch-${setting.id}`}
          aria-describedby={`ds-switch-${setting.id}-hint`}
          defaultChecked={setting.on}
          disabled={setting.disabled}
        />
      </div>
    ))}
  </ContextPanel>
);

const meta = {
  title: "Components/Switch",
  component: Switch,
} satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Permissions: Story = { render: () => <SwitchInContext /> };
