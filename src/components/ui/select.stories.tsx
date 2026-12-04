import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen } from "storybook/test";

import { cn } from "@/lib/utils";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select";

const collections = [
  {
    space: "Engineering",
    dot: "bg-space-cornflower",
    items: ["UI", "Agents", "Infra"],
  },
  { space: "Design", dot: "bg-space-orchid", items: ["Type", "Color"] },
];

const items = collections.flatMap(({ space, dot, items: children }) =>
  children.map((label) => ({ value: `${space} / ${label}`, label, dot }))
);

const Dot = ({ className }: { className: string }) => (
  <span
    aria-hidden="true"
    className={cn("size-2 shrink-0 rounded-[2px]", className)}
  />
);

const CollectionSelect = ({
  initialValue,
  invalid = false,
}: {
  initialValue?: string;
  invalid?: boolean;
}) => (
  <div className="flex max-w-60 flex-col gap-1">
    <Select defaultValue={initialValue ?? null} items={items}>
      <SelectTrigger
        aria-label="Collection"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "collection-error" : undefined}
        className="w-full"
      >
        <SelectValue placeholder="Choose a Collection">
          {(value: string | null) => {
            const item = items.find((entry) => entry.value === value);
            return item ? (
              <>
                <Dot className={item.dot} />
                {item.value}
              </>
            ) : (
              "Choose a Collection"
            );
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {collections.map(({ space, dot, items: children }, index) => (
          <SelectGroup key={space}>
            {index > 0 && <SelectSeparator />}
            <SelectLabel>{space}</SelectLabel>
            {children.map((label) => (
              <SelectItem key={label} value={`${space} / ${label}`}>
                <Dot className={dot} />
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
        <SelectSeparator />
        <SelectItem value="Archived" disabled>
          <Dot className="bg-subtle-foreground" />
          Archived
        </SelectItem>
      </SelectContent>
    </Select>
    {invalid && (
      <p id="collection-error" className="text-body-sm">
        Pick where this Capture lives.
      </p>
    )}
  </div>
);

const meta = {
  title: "Components/Select",
  component: Select,
  render: () => <CollectionSelect initialValue="Engineering / UI" />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Placeholder: Story = { render: () => <CollectionSelect /> };
export const Invalid: Story = { render: () => <CollectionSelect invalid /> };
export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("combobox", { name: "Collection" }));
    await expect(
      await screen.findByRole("option", { name: "Type" })
    ).toBeVisible();
  },
};
