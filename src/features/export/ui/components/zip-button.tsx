import { Download } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Two-tone ring from Paper 16.1: a faint track and a quarter arc.
const PreparingRing = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    fill="none"
    strokeWidth="2"
    className="size-4 animate-spin stroke-info"
  >
    <circle cx="8" cy="8" r="6" strokeOpacity="0.25" />
    <path d="M8 2A6 6 0 0 1 14 8" strokeLinecap="round" />
  </svg>
);

// The same button through every phase, so focus stays on it. While the ZIP is
// prepared it reads as a status instead of an action.
export const ZipButton = ({
  phase,
  label,
  icon: Icon = Download,
  disabled = false,
  className,
  onStart,
}: {
  phase: "idle" | "preparing" | "failed" | "started";
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  className?: string;
  onStart: () => void;
}) => {
  const preparing = phase === "preparing";
  return (
    <Button
      size="lg"
      aria-busy={preparing}
      disabled={preparing || disabled}
      focusableWhenDisabled={preparing}
      className={cn(
        preparing &&
          "bg-transparent text-foreground hover:bg-transparent active:bg-transparent",
        className
      )}
      onClick={onStart}
    >
      {preparing ? <PreparingRing /> : <Icon aria-hidden="true" />}
      {preparing && "Preparing ZIP…"}
      {phase === "failed" && "Retry"}
      {(phase === "idle" || phase === "started") && label}
    </Button>
  );
};
