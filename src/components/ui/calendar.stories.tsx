import type { Meta, StoryObj } from "@storybook/react-vite";
import { format } from "date-fns";
import { CalendarIcon, Check } from "lucide-react";
import { useState } from "react";
import type { DateRange as CalendarRange } from "react-day-picker";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { Calendar } from "./calendar";

const dateTrigger =
  "flex h-8 w-full items-center gap-2 rounded-sm border border-input bg-background px-3 text-left text-label outline-none hover:border-ring focus-visible:focus-ring aria-expanded:border-ring";

const rangePresets = [
  { label: "Today", value: "Dec 1" },
  { label: "Last 7 days", value: "Nov 24 – Dec 1" },
  { label: "Last 30 days", value: "Nov 1 – Dec 1" },
];

const presetRow =
  "flex h-8 w-full items-center justify-between rounded-sm px-3 text-left text-label outline-none hover:bg-highlight focus-visible:bg-highlight focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-disabled";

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
  const [custom, setCustom] = useState(false);
  const [range, setRange] = useState<CalendarRange>();
  const value =
    preset === "Custom range…" && range?.from && range.to
      ? `${format(range.from, "MMM d")} – ${format(range.to, "MMM d")}`
      : (rangePresets.find((item) => item.label === preset)?.value ??
        "Nov 24 – Dec 1");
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
          aria-label="Added date range"
          sideOffset={4}
          className={cn("gap-0 p-1.5", custom ? "w-fit" : "w-[220px]")}
        >
          {custom ? (
            <Calendar
              mode="range"
              defaultMonth={new Date(2026, 11, 1)}
              today={new Date(2026, 11, 1)}
              selected={range}
              onSelect={setRange}
              footer={
                <button
                  type="button"
                  className={presetRow}
                  disabled={!range?.from || !range.to}
                  onClick={() => {
                    setPreset("Custom range…");
                    setCustom(false);
                    setOpen(false);
                  }}
                >
                  Apply range
                </button>
              }
            />
          ) : (
            <RangePresetList
              selected={preset}
              onSelect={(label) => {
                if (label === "Custom range…") {
                  setCustom(true);
                  return;
                }
                setPreset(label);
                setOpen(false);
              }}
            />
          )}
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
  const [selected, setSelected] = useState<Date | undefined>(
    new Date(2026, 11, 4)
  );
  return (
    <Calendar
      mode="single"
      defaultMonth={new Date(2026, 11, 1)}
      selected={selected}
      onSelect={setSelected}
      today={new Date(2026, 11, 1)}
      buttonVariant="outline"
      className="rounded-md border bg-popover p-4"
    />
  );
};
export const Month: Story = { render: () => <MonthCalendar /> };

const ReverifyDate = () => {
  const [date, setDate] = useState<Date>();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex max-w-[260px] flex-col gap-2">
      <span id="reverify-label" className="text-label font-medium">
        Reverify by
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-labelledby="reverify-label reverify-value"
          className={dateTrigger}
        >
          <CalendarIcon className="size-3.5 shrink-0" />
          <span
            id="reverify-value"
            className={cn(
              "font-mono text-mono",
              !date && "text-muted-foreground"
            )}
          >
            {date ? format(date, "MMM d, yyyy") : "Pick a date"}
          </span>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Choose reverification date"
          className="w-fit p-1.5"
        >
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={new Date(2026, 11, 1)}
            today={new Date(2026, 11, 1)}
            onSelect={(next) => {
              setDate(next);
              setOpen(false);
            }}
            buttonVariant="outline"
          />
        </PopoverContent>
      </Popover>
      <p className="text-body-sm text-muted-foreground">
        We remind you to recheck the source on this date.
      </p>
    </div>
  );
};
export const DatePicker: Story = { render: () => <ReverifyDate /> };
