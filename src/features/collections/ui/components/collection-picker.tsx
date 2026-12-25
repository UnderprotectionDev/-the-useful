import { Check, Folder } from "lucide-react";
import { useState } from "react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  collectionLineage,
  collectionTree,
  matchCollections,
} from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { cn } from "@/lib/utils";

const rowClass =
  "min-h-9 gap-2.5 rounded-md px-2.5 py-1 text-[12px] leading-4 text-foreground [&>svg:last-child]:hidden";

const Box = ({ checked }: { checked: boolean }) => (
  <span
    aria-hidden="true"
    className={cn(
      "grid size-4 shrink-0 place-items-center rounded-[5px]",
      checked
        ? "bg-foreground text-background"
        : "border-[1.5px] border-border-strong"
    )}
  >
    {checked && <Check className="size-2.5 stroke-3" />}
  </span>
);

// The Library as one indented tree. A typed name lists its matches instead,
// closest first, each with the path it sits in. With `memberships`, rows show
// the Item's current Memberships as Added; with `checked`, rows are choices.
export const CollectionPicker = ({
  label,
  collections,
  currentId,
  memberships,
  checked,
  disabled = false,
  className,
  onSelect,
}: {
  label: string;
  collections: CollectionSummary[];
  currentId?: string;
  memberships?: Set<string>;
  checked?: string[];
  disabled?: boolean;
  className?: string;
  onSelect: (entry: CollectionSummary) => void;
}) => {
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  const rows = searching
    ? matchCollections(collections, query).map((entry) => ({ entry, depth: 0 }))
    : collectionTree(collections);
  return (
    <Command shouldFilter={false} className="bg-transparent" label={label}>
      <CommandInput
        placeholder="Find a Collection"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList
        className={cn(
          "max-h-[min(20rem,var(--available-height))] p-1.5",
          className
        )}
      >
        <CommandEmpty>No matching Collections.</CommandEmpty>
        <CommandGroup className="p-0">
          {rows.map(({ entry, depth }) => {
            const here = entry.id === currentId;
            const added = memberships?.has(entry.id) === true;
            const chosen = checked?.includes(entry.id) === true;
            const lineage = collectionLineage(collections, entry);
            const parents = lineage
              .slice(0, -1)
              .map(({ name }) => name)
              .join(" › ");
            const boxed = memberships !== undefined || checked !== undefined;
            return (
              <CommandItem
                key={entry.id}
                value={entry.id}
                // Moving to the Collection being viewed changes nothing.
                disabled={disabled || added || (here && !boxed)}
                aria-checked={boxed ? added || chosen : undefined}
                onSelect={() => {
                  onSelect(entry);
                }}
                className={rowClass}
                style={{ paddingLeft: `${0.625 + depth}rem` }}
              >
                {boxed && <Box checked={added || chosen} />}
                {entry.parentId === null ? (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: spaceColor(entry.name) }}
                    className="mx-[3px] size-2 shrink-0 rounded-[2px]"
                  />
                ) : (
                  <Folder
                    aria-hidden="true"
                    className="size-3.5 text-muted-foreground"
                  />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  {/* Read before the name, so same names stay apart. */}
                  {parents !== "" && (
                    <span
                      className={cn(
                        "order-last truncate text-caption text-subtle-foreground",
                        !searching && "sr-only"
                      )}
                    >
                      {parents}
                      <span className="sr-only"> › </span>
                    </span>
                  )}
                  <span
                    className={cn(
                      "truncate",
                      entry.parentId === null && "font-semibold"
                    )}
                  >
                    {entry.name}
                  </span>
                </span>
                {here && !added && (
                  <span className="shrink-0 text-caption text-subtle-foreground">
                    here
                  </span>
                )}
                {added && <span className="shrink-0 text-caption">Added</span>}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
};
