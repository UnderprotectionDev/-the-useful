import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link2, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const spaces = [
  { value: "engineering-ui", label: "Engineering / UI" },
  { value: "design-navigation", label: "Design / Navigation" },
  { value: "product-discovery", label: "Product / Discovery" },
];

const formRules = [
  "One column on narrow widths; pair only short, related fields (Title + Space).",
  "20 px between fields, 8 px from label to control.",
  "Actions bottom right. One pink primary, outline Cancel. Enter submits, esc closes.",
  "Validate on blur, never while typing. Keep entered text when showing an error.",
];

const CaptureForm = () => (
  <div className="flex flex-col gap-10 lg:flex-row">
    <form
      aria-labelledby="ds-form-title"
      className="flex w-full min-w-0 flex-col gap-5 rounded-lg bg-popover p-5 inset-ring-1 inset-ring-border sm:p-6 lg:w-[560px] lg:shrink-0"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <div className="flex items-center justify-between">
        <h1 id="ds-form-title" className="text-title font-bold">
          Capture
        </h1>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Close">
          <X />
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ds-form-source">Source URL</Label>
        <InputGroup>
          <InputGroupAddon>
            <Link2 className="text-subtle-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            id="ds-form-source"
            defaultValue="https://ui.shadcn.com/docs/components/select"
            className="font-mono text-mono"
          />
        </InputGroup>
      </div>
      <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Label htmlFor="ds-form-title-input">Title</Label>
          <Input id="ds-form-title-input" defaultValue="shadcn/ui · Select" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Label htmlFor="ds-form-space">Space</Label>
          <Select items={spaces} defaultValue="engineering-ui">
            <SelectTrigger id="ds-form-space" className="w-full">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-[2px] bg-space-cornflower"
              />
              <SelectValue className="flex-1 text-left" />
            </SelectTrigger>
            <SelectContent>
              {spaces.map((space) => (
                <SelectItem key={space.value} value={space.value}>
                  {space.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline gap-2">
          <Label htmlFor="ds-form-why">Why it matters</Label>
          <span className="font-mono text-mono-sm text-subtle-foreground">
            optional
          </span>
        </div>
        <Textarea
          id="ds-form-why"
          defaultValue="Reference for listbox keyboard handling."
          className="min-h-[72px]"
        />
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" size="lg">
          Cancel
        </Button>
        <Button type="submit" size="lg">
          <Plus />
          Capture
        </Button>
      </div>
    </form>
    <ol className="flex flex-1 flex-col gap-3.5 pt-2">
      {formRules.map((rule, index) => (
        <li key={rule} className="flex gap-3">
          <span className="font-mono text-mono-sm leading-[21px] font-medium text-muted-foreground">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="text-body-sm text-muted-foreground">{rule}</span>
        </li>
      ))}
    </ol>
  </div>
);

const meta = { title: "Patterns/Capture" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Form: Story = { render: () => <CaptureForm /> };
