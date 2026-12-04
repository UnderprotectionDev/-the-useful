import type { Meta, StoryObj } from "@storybook/react-vite";

import { Separator } from "@/components/ui/separator";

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
const SeparatorDemo = () => (
  <div className="flex flex-wrap items-start gap-12">
    <div className="flex w-full max-w-80 flex-col gap-3">
      <StateLabel className="text-mono-sm font-normal tracking-mono-sm normal-case">
        HORIZONTAL · divider
      </StateLabel>
      <p className="text-label">All Items</p>
      <Separator />
      <p className="text-label">Trash</p>
    </div>
    <div className="flex min-w-0 flex-col gap-3">
      <StateLabel className="text-mono-sm font-normal tracking-mono-sm normal-case">
        VERTICAL · in a toolbar
      </StateLabel>
      <div className="flex h-8 flex-wrap items-center gap-3">
        <span className="text-label">Engineering</span>
        <Separator
          orientation="vertical"
          className="h-4 bg-border data-[orientation=vertical]:self-center"
        />
        <span className="font-mono text-mono-sm text-subtle-foreground">
          27 Items
        </span>
        <Separator
          orientation="vertical"
          className="h-4 bg-border data-[orientation=vertical]:self-center"
        />
        <span className="font-mono text-mono-sm text-subtle-foreground">
          edited 2d ago
        </span>
      </div>
    </div>
  </div>
);

const meta = {
  title: "Components/Separator",
  component: Separator,
  argTypes: {
    orientation: {
      description: "Line direction.",
      control: false,
      table: {
        type: { summary: '"horizontal" | "vertical"' },
        defaultValue: { summary: '"horizontal"' },
      },
    },
  },
} satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Examples: Story = { render: () => <SeparatorDemo /> };
