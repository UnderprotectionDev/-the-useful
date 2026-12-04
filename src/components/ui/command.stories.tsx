import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Code, Plus, Sparkle, Circle } from "lucide-react";
import { useState } from "react";
import { expect } from "storybook/test";

import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const paletteItems = [
  {
    name: "review-pr",
    meta: "Reusable Part · AI & Workflows / Skills",
    icon: Sparkle,
    swatch: "bg-space-mint",
  },
  {
    name: "Code review checklist",
    meta: "Recipe · Engineering / Code review",
    icon: Code,
    swatch: "bg-space-cornflower",
  },
  {
    name: "Review states in Linear",
    meta: "Reference · Design / Patterns",
    icon: Circle,
    swatch: "bg-space-orchid",
  },
];

const paletteSpaces = [
  {
    name: "AI & Workflows",
    className: "bg-space-mint data-[selected=false]:bg-space-mint",
  },
  {
    name: "Engineering",
    className: "bg-space-cornflower data-[selected=false]:bg-space-cornflower",
  },
  {
    name: "Design",
    className: "bg-space-orchid data-[selected=false]:bg-space-orchid",
  },
  {
    name: "Product",
    className: "bg-space-yellow data-[selected=false]:bg-space-yellow",
  },
];

const PaletteFooter = ({ count }: { count: number }) => (
  <div className="flex h-8 items-center justify-end border-t border-border-raised px-3">
    <span className="font-mono text-mono-sm whitespace-nowrap text-subtle-foreground">
      {count} results
    </span>
  </div>
);

const run = (label: string) => {
  toast.add({ title: label });
};

const InlineCommandPalette = () => {
  const [search, setSearch] = useState("review");
  const query = search.trim().toLowerCase();
  // Items filter by the query; Actions and Spaces stay as quick navigation.
  const items = paletteItems.filter((item) =>
    `${item.name} ${item.meta}`.toLowerCase().includes(query)
  );
  const count = items.length + 2 + paletteSpaces.length;
  return (
    <Command
      shouldFilter={false}
      label="Command palette"
      className="relative size-auto w-full max-w-[640px] self-start justify-self-center p-0 shadow-menu [grid-area:1/1] sm:mt-5"
    >
      <CommandInput
        aria-label="Search Items, actions and Spaces"
        value={search}
        onValueChange={setSearch}
      />
      <CommandList className="max-h-none">
        <CommandGroup heading="Items">
          {items.map((item) => (
            <CommandItem
              key={item.name}
              value={`${item.name} ${item.meta}`}
              onSelect={() => {
                run(`Opened ${item.name}`);
              }}
            >
              <span
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-xs text-space-foreground",
                  item.swatch
                )}
              >
                <item.icon
                  className="size-2.5! text-space-foreground!"
                  strokeWidth={2.5}
                />
              </span>
              <span className="max-w-[60%] shrink-0 truncate font-semibold">
                {item.name}
              </span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {item.meta}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem
            value="Capture to Inbox"
            onSelect={() => {
              run("Opened Capture");
            }}
          >
            <Plus className="text-muted-foreground" />
            <span className="flex-1">Capture to Inbox…</span>
          </CommandItem>
          <CommandItem
            value="Unreviewed agent items"
            onSelect={() => {
              run("Opened unreviewed agent items");
            }}
          >
            <Check className="text-muted-foreground" />
            <span className="flex-1">Unreviewed agent items</span>
            <span className="rounded-full bg-warning px-1.5 font-mono text-mono-sm font-semibold text-warning-foreground">
              3
            </span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup
          heading="Spaces"
          className="**:[[cmdk-group-items]]:flex **:[[cmdk-group-items]]:flex-wrap **:[[cmdk-group-items]]:gap-2 **:[[cmdk-group-items]]:px-3 **:[[cmdk-group-items]]:pt-1 **:[[cmdk-group-items]]:pb-2"
        >
          {paletteSpaces.map((space) => (
            <CommandItem
              key={space.name}
              value={`Space ${space.name}`}
              onSelect={() => {
                run(`Opened ${space.name}`);
              }}
              className={cn(
                "min-h-7 rounded-sm px-2.5 py-0 text-label font-medium text-space-foreground data-selected:text-space-foreground data-[selected=true]:ring-2 data-[selected=true]:ring-foreground [&>svg:last-child]:hidden",
                space.className
              )}
            >
              {space.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      <PaletteFooter count={count} />
    </Command>
  );
};

const meta = {
  title: "Components/Command",
  component: Command,
} satisfies Meta<typeof Command>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Palette: Story = { render: () => <InlineCommandPalette /> };

export const Filtered: Story = {
  ...Palette,
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByRole("combobox"));
    await userEvent.type(canvas.getByRole("combobox"), "Linear");
    await expect(
      await canvas.findByRole("option", { name: /Review states in Linear/u })
    ).toBeVisible();
    await expect(
      canvas.queryByRole("option", { name: /review-pr/u })
    ).not.toBeInTheDocument();
  },
};
