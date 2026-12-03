import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";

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
const InputGroupExamples = () => (
  <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-2">
      <StateLabel>Icon + suffix</StateLabel>
      <InputGroup>
        <InputGroupAddon>
          <Search className="text-subtle-foreground" />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Search your library"
          placeholder="Search your library"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText className="font-mono text-mono-sm text-subtle-foreground">
            248 parts
          </InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </div>
    <div className="flex flex-col gap-2">
      <StateLabel>Prefix</StateLabel>
      <InputGroup>
        <InputGroupAddon className="self-stretch border-r border-border-raised py-0 pr-2.5">
          <InputGroupText className="font-mono text-mono text-subtle-foreground">
            https://
          </InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Blocks URL"
          defaultValue="ui.shadcn.com/blocks"
          className="pl-3 font-mono text-mono"
        />
      </InputGroup>
    </div>
    <div className="flex flex-col gap-2">
      <StateLabel>Button</StateLabel>
      <InputGroup>
        <InputGroupAddon>
          <Link2 className="text-subtle-foreground" />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Repository URL"
          defaultValue="github.com/shadcn-ui/ui"
          className="font-mono text-mono"
        />
        <InputGroupAddon align="inline-end">
          <Button size="sm">Capture</Button>
        </InputGroupAddon>
      </InputGroup>
    </div>
  </div>
);

const meta = {
  title: "Components/Input Group",
  component: InputGroup,
} satisfies Meta<typeof InputGroup>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Examples: Story = { render: () => <InputGroupExamples /> };
