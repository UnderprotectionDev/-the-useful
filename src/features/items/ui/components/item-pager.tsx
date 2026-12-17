import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const itemStepLabels = {
  previous: "Previous Item",
  next: "Next Item",
} as const;
const stepIcons = { previous: ChevronLeft, next: ChevronRight } as const;

type ItemStepDirection = "previous" | "next";

// "‹ 1 of 58 ›" frame shared by the Item modal and the Item page.
export const ItemPagerFrame = ({
  label,
  name,
  renderStep,
}: {
  label: ReactNode;
  // Accessible name of the list being paged, such as "Items in Inbox".
  name: string;
  renderStep: (direction: ItemStepDirection) => ReactNode;
}) => (
  <nav
    aria-label={name}
    className="flex h-8 shrink-0 items-center gap-0.5 rounded-md px-1 inset-ring-1 inset-ring-border-raised"
  >
    {renderStep("previous")}
    <span
      aria-live="polite"
      className="px-1 text-[12px] leading-4 whitespace-nowrap text-sidebar-foreground tabular-nums"
    >
      {label}
    </span>
    {renderStep("next")}
  </nav>
);

interface StepLinkProps {
  className: string;
  "aria-label": string;
  children: ReactNode;
}

export const ItemPagerStep = <Step,>({
  direction,
  step,
  renderLink,
  onSelect,
}: {
  direction: ItemStepDirection;
  step: Step | undefined;
  // Renders an available step as a link; otherwise a button calls onSelect.
  renderLink?: (step: Step, props: StepLinkProps) => ReactElement;
  onSelect?: (step: Step) => void;
}) => {
  const Icon = stepIcons[direction];
  const label = itemStepLabels[direction];
  const className = "text-muted-foreground";
  if (step !== undefined && renderLink) {
    return renderLink(step, {
      className: cn(
        buttonVariants({ variant: "ghost", size: "icon-xs" }),
        className
      ),
      "aria-label": label,
      children: <Icon aria-hidden="true" />,
    });
  }
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      disabled={step === undefined}
      onClick={
        step !== undefined && onSelect
          ? () => {
              onSelect(step);
            }
          : undefined
      }
      className={className}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
};
