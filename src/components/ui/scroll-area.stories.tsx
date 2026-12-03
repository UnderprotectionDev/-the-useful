import type { Meta, StoryObj } from "@storybook/react-vite";

import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const spaces = [
  { name: "Design", color: "bg-space-orchid" },
  { name: "Engineering", color: "bg-space-cornflower" },
  { name: "Product", color: "bg-space-yellow" },
  { name: "AI & Workflows", color: "bg-space-mint" },
  { name: "Research", color: "bg-space-moss" },
  { name: "Writing", color: "bg-space-apricot" },
  { name: "Reading", color: "bg-space-sky" },
  { name: "Talks", color: "bg-space-periwinkle" },
];

const mcpConfig = `{
  "mcpServers": {
    "useful-parts": {
      "command": "bunx",
      "args": ["useful-parts-mcp", "--space", "engineering"]
    }
  }
}`;

const ScrollAreaDemo = () => (
  <div className="flex flex-wrap items-start gap-6">
    <ScrollArea
      aria-label="Spaces"
      className="h-[184px] w-full max-w-[280px] rounded-md border border-border-raised bg-popover [&_[data-slot=scroll-area-scrollbar]]:w-3 [&_[data-slot=scroll-area-scrollbar]]:border-0 [&_[data-slot=scroll-area-scrollbar]]:px-[3px] [&_[data-slot=scroll-area-scrollbar]]:py-2.5 [&_[data-slot=scroll-area-scrollbar]]:opacity-0 [&_[data-slot=scroll-area-scrollbar]]:transition-opacity hover:[&_[data-slot=scroll-area-scrollbar]]:opacity-100 has-focus-visible:[&_[data-slot=scroll-area-scrollbar]]:opacity-100 [&_[data-slot=scroll-area-scrollbar][data-scrolling]]:opacity-100 [&_[data-slot=scroll-area-thumb]]:bg-border-badge"
    >
      <ul className="flex flex-col p-1.5">
        {spaces.map((space) => (
          <li
            key={space.name}
            className={cn(
              "flex h-7 shrink-0 items-center gap-2 rounded-md px-2 text-label",
              space.name === "Product" && "bg-highlight"
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-3.5 shrink-0 rounded-xs", space.color)}
            />
            {space.name}
          </li>
        ))}
      </ul>
    </ScrollArea>
    <pre
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable code region must be keyboard reachable
      tabIndex={0}
      aria-label="MCP server config"
      className="h-[184px] w-full max-w-[420px] min-w-0 [scrollbar-width:thin] [scrollbar-color:var(--color-input)_transparent] overflow-auto rounded-md border bg-background px-3.5 py-3 font-mono text-mono whitespace-pre text-foreground outline-none focus-visible:focus-ring"
    >
      {mcpConfig}
    </pre>
  </div>
);

const meta = {
  title: "Components/Scroll Area",
  component: ScrollArea,
} satisfies Meta<typeof ScrollArea>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Examples: Story = { render: () => <ScrollAreaDemo /> };
