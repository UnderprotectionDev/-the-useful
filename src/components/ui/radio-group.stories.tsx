import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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

const stances = [
  [
    "unspecified",
    "Unspecified",
    "No stance yet. The default for a fresh Capture.",
  ],
  ["inspiration", "Inspiration", "Worth looking at; agents may borrow ideas."],
  ["preference", "Preference", "Prefer this when there is a choice."],
  ["rule", "Rule", "Always follow. Agents treat it as a constraint."],
  ["alternative", "Alternative", "Acceptable substitute for a preferred item."],
  ["avoid", "Avoid", "Do not use. Agents steer away from it."],
] as const;

const RadioInContext = () => (
  <ContextPanel className="gap-3.5 p-5 md:max-w-[440px]">
    <StateLabel>
      <span id="ds-stance-label">IN CONTEXT · STANCE</span>
    </StateLabel>
    <RadioGroup
      aria-labelledby="ds-stance-label"
      defaultValue="preference"
      className="gap-3.5"
    >
      {stances.map(([value, label, hint]) => (
        <div key={value} className="flex items-start gap-2.5">
          <span className="flex pt-px">
            <RadioGroupItem
              id={`ds-stance-${value}`}
              value={value}
              aria-describedby={`ds-stance-${value}-hint`}
            />
          </span>
          <div className="flex flex-col gap-0.5">
            <Label htmlFor={`ds-stance-${value}`}>{label}</Label>
            <p
              id={`ds-stance-${value}-hint`}
              className="text-label text-subtle-foreground"
            >
              {hint}
            </p>
          </div>
        </div>
      ))}
    </RadioGroup>
  </ContextPanel>
);

const meta = {
  title: "Components/Radio Group",
  component: RadioGroup,
} satisfies Meta<typeof RadioGroup>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Stance: Story = { render: () => <RadioInContext /> };
