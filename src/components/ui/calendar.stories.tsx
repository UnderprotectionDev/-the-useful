import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarIcon, Check } from "lucide-react";
import { useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { Calendar } from "./calendar";

const dateTrigger =
  "flex h-8 w-full items-center gap-2 rounded-sm border border-input px-3 text-left outline-none focus-visible:focus-ring aria-expanded:border-ring";

const rangePresets = [
  { label: "Today", value: "Dec 1" },
  { label: "Last 7 days", value: "Nov 24 – Dec 1" },
  { label: "Last 30 days", value: "Nov 1 – Dec 1" },
];

const presetRow =
  "flex h-8 w-full items-center justify-between rounded-sm px-3 text-left text-label outline-none hover:bg-highlight focus-visible:bg-highlight";

const RangePresetList = ({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect?: (label: string) => void;
}) => (
  <>
    {rangePresets.map((preset) => (
      <button
        key={preset.label}
        type="button"
        aria-pressed={preset.label === selected}
        onClick={() => onSelect?.(preset.label)}
        className={cn(presetRow, preset.label === selected && "font-medium")}
      >
        {preset.label}
        {preset.label === selected ? <Check className="size-4" /> : null}
      </button>
    ))}
    <div className="-mx-1.5 my-1 h-px bg-border-raised" />
    <button
      type="button"
      onClick={() => onSelect?.("Custom range…")}
      className={presetRow}
    >
      Custom range…
    </button>
  </>
);

const RangePicker = () => {
  const [preset, setPreset] = useState("Last 7 days");
  const [open, setOpen] = useState(false);
  const value =
    rangePresets.find((item) => item.label === preset)?.value ??
    "Nov 24 – Dec 1";
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span id="ds-range-label" className="text-label font-medium">
        Added · range
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-labelledby="ds-range-label ds-range-value"
          className={cn(dateTrigger, "max-w-[280px]")}
        >
          <CalendarIcon className="size-3.5 shrink-0" />
          <span id="ds-range-value" className="font-mono text-mono">
            {value}
          </span>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={4}
          className="w-[220px] gap-0 p-1.5"
        >
          <RangePresetList
            selected={preset}
            onSelect={(label) => {
              if (label !== "Custom range…") {
                setPreset(label);
              }
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
};

const meta = {
  title: "Components/Calendar",
  component: Calendar,
} satisfies Meta<typeof Calendar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const DateRange: Story = { render: () => <RangePicker /> };

const MonthCalendar = () => {
  const [selected, setSelected] = useState<Date>();
  return (
    <Calendar
      mode="single"
      defaultMonth={new Date(2026, 11, 1)}
      selected={selected}
      onSelect={setSelected}
      disabled={{ before: new Date(2026, 11, 1) }}
    />
  );
};
export const Month: Story = { render: () => <MonthCalendar /> };
