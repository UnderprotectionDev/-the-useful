import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Code, Shapes, Spline } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
} from "@/components/ui/item";
import { cn } from "@/lib/utils";

const itemRows = [
  {
    id: "search-items",
    title: "MCP tool: search_items",
    meta: "Reusable Part · Engineering / Data & Server",
    ink: "bg-space-cornflower",
    icon: <Code />,
    badge: (
      <Badge>
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-subtle-foreground"
        />
        Codex · Raw
      </Badge>
    ),
    age: "2h",
  },
  {
    id: "onboarding",
    title: "Onboarding checklist screens",
    meta: "Reference · Design / Onboarding",
    ink: "bg-space-orchid",
    icon: <Shapes />,
    badge: <Badge>Inspiration</Badge>,
    age: "5h",
  },
  {
    id: "prd-prompt",
    title: "Notes → PRD prompt",
    meta: "Reusable Part · prompt · 2 variables",
    ink: "bg-space-mint",
    icon: <Spline />,
    badge: (
      <Badge>
        <Check className="stroke-3 text-success" />
        Verified
      </Badge>
    ),
    age: "1d",
  },
];

const ItemList = () => {
  const [selected, setSelected] = useState("onboarding");
  return (
    <ul
      aria-label="Items"
      className="flex w-full max-w-[820px] flex-col rounded-md border border-border bg-card p-1.5"
    >
      {itemRows.map((row) => (
        <li key={row.id}>
          <Item
            // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- useRender merges the visible children into this button.
            render={<button type="button" />}
            aria-pressed={selected === row.id}
            onClick={() => {
              setSelected(row.id);
            }}
            className="flex-nowrap gap-3.5 border-0 px-3 py-2.5 text-left hover:bg-highlight focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring focus-visible:outline-solid aria-pressed:bg-selection"
          >
            <ItemMedia
              className={cn(
                "size-8 self-center! rounded-sm text-space-foreground [&_svg]:size-4 [&_svg]:stroke-[2.4]",
                row.ink
              )}
            >
              {row.icon}
            </ItemMedia>
            <ItemContent className="min-w-0 gap-0.5">
              <span className="truncate text-label font-semibold">
                {row.title}
              </span>
              <span className="truncate text-body-sm text-muted-foreground">
                {row.meta}
              </span>
            </ItemContent>
            <ItemActions className="shrink-0 justify-end sm:w-45">
              <span className="hidden sm:contents">{row.badge}</span>
              <span className="w-6 shrink-0 text-right font-mono text-mono-sm text-subtle-foreground">
                {row.age}
              </span>
            </ItemActions>
          </Item>
        </li>
      ))}
    </ul>
  );
};

const meta = {
  title: "Components/Item",
  component: Item,
  argTypes: {
    variant: {
      description: "Row surface.",
      control: false,
      table: {
        type: { summary: '"default" | "outline" | "muted"' },
        defaultValue: { summary: '"default"' },
      },
    },
    size: {
      description: "Row density.",
      control: false,
      table: {
        type: { summary: '"default" | "sm" | "xs"' },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Item>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Rows: Story = { render: () => <ItemList /> };
