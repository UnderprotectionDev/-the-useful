import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy } from "lucide-react";

import { Input } from "./input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";
import { toast } from "./toast";

const meta = {
  title: "Components/Input",
  component: Input,
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Input aria-label="Source URL" placeholder="Search your library" />
  ),
};
export const Filled: Story = {
  render: () => <Input aria-label="Source URL" defaultValue="shadcn select" />,
};
export const Invalid: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-1">
      <Input
        aria-label="Source URL"
        aria-invalid
        aria-describedby="source-error"
        defaultValue="https://ui.shadcn"
      />
      <p id="source-error" className="text-body-sm">
        Enter a complete URL.
      </p>
    </div>
  ),
};
const copySource = async () => {
  try {
    await navigator.clipboard.writeText("ui.shadcn.com");
    toast.add({ title: "Copied source URL", type: "copy" });
  } catch {
    toast.add({ title: "Could not copy source URL", type: "error" });
  }
};

export const ReadOnly: Story = {
  render: () => (
    <InputGroup className="max-w-sm">
      <InputGroupInput aria-label="Source URL" readOnly value="ui.shadcn.com" />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          aria-label="Copy source URL"
          onClick={() => {
            void copySource();
          }}
        >
          <Copy className="size-3.5" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  ),
};
export const Disabled: Story = {
  render: () => (
    <Input
      aria-label="Search your library"
      disabled
      placeholder="Search your library"
    />
  ),
};
