import type { ComboboxRootActions } from "@base-ui/react/combobox";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Search } from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { expect, screen } from "storybook/test";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { InputGroupAddon } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

const Dot = ({ className }: { className: string }) => (
  <span
    aria-hidden="true"
    className={cn("size-2 shrink-0 rounded-[2px]", className)}
  />
);

const Highlight = ({ text, query }: { text: string; query: string }) => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return text;
  }
  const parts: ReactNode[] = [];
  const haystack = text.toLowerCase();
  let cursor = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    if (index > cursor) {
      parts.push(text.slice(cursor, index));
    }
    parts.push(
      <mark
        key={index}
        className="bg-transparent font-bold text-foreground underline decoration-foreground decoration-1 underline-offset-3"
      >
        {text.slice(index, index + needle.length)}
      </mark>
    );
    cursor = index + needle.length;
    index = haystack.indexOf(needle, cursor);
  }
  parts.push(text.slice(cursor));
  return parts;
};

interface ComboCollection {
  value: string;
  label: string;
  path: string;
  dot: string;
}

const comboSeed: ComboCollection[] = [
  { value: "type", label: "Type", path: "Design", dot: "bg-space-orchid" },
  {
    value: "typescale",
    label: "Typescale tokens",
    path: "Design / Type",
    dot: "bg-space-orchid",
  },
  {
    value: "prototypes",
    label: "Prototypes",
    path: "Product",
    dot: "bg-space-yellow",
  },
  { value: "ui", label: "UI", path: "Engineering", dot: "bg-space-cornflower" },
  {
    value: "agents",
    label: "Agents",
    path: "Engineering",
    dot: "bg-space-cornflower",
  },
  {
    value: "skills",
    label: "Skills",
    path: "AI & Workflows",
    dot: "bg-space-mint",
  },
];

const comboLabel = (item: ComboCollection) => `${item.path} / ${item.label}`;

const CollectionCombobox = () => {
  const actions = useRef<ComboboxRootActions>(null);
  const [items, setItems] = useState(comboSeed);
  const [value, setValue] = useState<ComboCollection | null>(
    comboSeed[0] ?? null
  );
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? items.filter((item) => item.label.toLowerCase().includes(needle))
    : items;
  const canCreate =
    needle.length > 0 &&
    !items.some((item) => item.label.toLowerCase() === needle);
  const create = () => {
    const name = query.trim();
    const next = {
      value: `new-${name.toLowerCase()}`,
      label: name,
      path: "Design",
      dot: "bg-space-orchid",
    };
    setItems((current) => [...current, next]);
    setValue(next);
    setQuery("");
    actions.current?.close();
  };
  return (
    <Combobox
      actionsRef={actions}
      items={items}
      filteredItems={filtered}
      filter={null}
      autoHighlight
      value={value}
      onValueChange={(next: ComboCollection | null) => {
        setValue(next);
        setQuery("");
      }}
      inputValue={query}
      onInputValueChange={setQuery}
      itemToStringLabel={(item: ComboCollection) => item.label}
      isItemEqualToValue={(a: ComboCollection, b: ComboCollection) =>
        a.value === b.value
      }
    >
      <ComboboxTrigger
        aria-label="Collection to link"
        className="flex h-8 w-70 max-w-full items-center gap-2 rounded-sm border border-border-strong bg-background pr-2 pl-3 text-left text-label outline-none hover:border-ring focus-visible:focus-ring data-popup-open:border-ring"
      >
        {value ? <Dot className={value.dot} /> : null}
        <span className="min-w-0 flex-1 truncate">
          <ComboboxValue>
            {(current: ComboCollection | null) =>
              current ? comboLabel(current) : "Choose a Collection"
            }
          </ComboboxValue>
        </span>
      </ComboboxTrigger>
      <ComboboxContent
        aria-label="Choose a Collection"
        className="w-70 min-w-0"
      >
        <ComboboxInput
          showTrigger={false}
          placeholder="Find a Collection"
          aria-label="Find a Collection"
          className="h-9! rounded-none! border-0! border-b! border-border! bg-transparent! px-0.5 caret-primary"
        >
          <InputGroupAddon align="inline-start">
            <Search className="size-3.5 text-subtle-foreground" />
          </InputGroupAddon>
        </ComboboxInput>
        <ComboboxEmpty className="flex-col gap-1 py-6">
          <span className="text-label font-medium text-foreground">
            No Collection matches
          </span>
          <span className="text-label text-subtle-foreground">
            Check the spelling or create a new one.
          </span>
        </ComboboxEmpty>
        <ComboboxList>
          {filtered.length > 0 ? (
            <ComboboxGroup>
              <ComboboxLabel>Collections · {filtered.length}</ComboboxLabel>
              {filtered.map((item) => (
                <ComboboxItem key={item.value} value={item}>
                  <Dot className={item.dot} />
                  <span className="shrink-0">
                    <Highlight text={item.label} query={query} />
                  </span>
                  <span className="ml-auto min-w-0 truncate font-mono text-mono-sm text-subtle-foreground">
                    {item.path}
                  </span>
                </ComboboxItem>
              ))}
            </ComboboxGroup>
          ) : null}
        </ComboboxList>
        {canCreate ? (
          <>
            <ComboboxSeparator />
            <button
              type="button"
              onClick={create}
              className="flex h-8 w-full items-center gap-2 rounded-sm px-3 text-left text-label text-muted-foreground outline-none hover:bg-highlight hover:text-foreground focus-visible:bg-highlight focus-visible:text-foreground focus-visible:focus-ring"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Create “{query.trim()}” in Design
            </button>
          </>
        ) : null}
      </ComboboxContent>
    </Combobox>
  );
};

const meta = {
  title: "Components/Combobox",
  component: Combobox,
} satisfies Meta<typeof Combobox>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Collections: Story = { render: () => <CollectionCombobox /> };

export const Filtering: Story = {
  ...Collections,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("combobox", { name: "Collection to link" })
    );
    await userEvent.type(
      await screen.findByRole("combobox", { name: "Find a Collection" }),
      "ty"
    );
    await expect(
      await screen.findByRole("option", { name: /Typescale tokens/u })
    ).toBeVisible();
  },
};
export const NoMatches: Story = {
  ...Collections,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("combobox", { name: "Collection to link" })
    );
    await userEvent.type(
      await screen.findByRole("combobox", { name: "Find a Collection" }),
      "kubernetes"
    );
    await expect(
      await screen.findByText("No Collection matches")
    ).toBeVisible();
  },
};
