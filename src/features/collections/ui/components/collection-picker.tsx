import { Check } from "lucide-react";
import { useState } from "react";
import type { CSSProperties } from "react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  collectionLineage,
  collectionPath,
} from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";

type SpaceInk = CSSProperties & { "--space-ink": string };

const rowClass =
  "h-9 min-h-0 gap-2.5 rounded-md px-2.5 text-[12px] leading-4 text-foreground [&>svg:last-child]:hidden";

// Space name in its ink, then the rest of the full path.
const InkedPath = ({
  collections,
  entry,
}: {
  collections: CollectionSummary[];
  entry: CollectionSummary;
}) => {
  const [space, ...rest] = collectionLineage(collections, entry);
  return (
    <span className="min-w-0 flex-1 truncate">
      <span className="space-text">{space?.name}</span>
      {rest.map(({ id, name }) => (
        <span key={id}> › {name}</span>
      ))}
    </span>
  );
};

const Box = ({ checked }: { checked: boolean }) =>
  checked ? (
    <span
      aria-hidden="true"
      className="grid size-4 shrink-0 place-items-center rounded-[5px] bg-foreground text-background"
    >
      <Check className="size-2.5 stroke-3" />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 rounded-[5px] border-[1.5px] border-border-strong"
    />
  );

// Finds a Collection anywhere in the Library by its full path. With
// `memberships`, rows show the Item's current Memberships as Added.
export const CollectionPicker = ({
  label,
  collections,
  currentId,
  memberships,
  disabled = false,
  onSelect,
}: {
  label: string;
  collections: CollectionSummary[];
  currentId?: string;
  memberships?: Set<string>;
  disabled?: boolean;
  onSelect: (entry: CollectionSummary) => void;
}) => {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = collections
    .map((entry) => ({ entry, path: collectionPath(collections, entry) }))
    .filter(({ path }) => path.toLowerCase().includes(needle));
  const isMember = (id: string) => memberships?.has(id) === true;
  const member = matches.filter(({ entry }) => isMember(entry.id));
  const others = matches.filter(({ entry }) => !isMember(entry.id));
  const row = (entry: CollectionSummary) => {
    const here = entry.id === currentId;
    const checked = memberships?.has(entry.id) === true;
    const [space] = collectionLineage(collections, entry);
    const ink: SpaceInk = { "--space-ink": spaceColor(space?.name ?? "") };
    return (
      <CommandItem
        key={entry.id}
        value={entry.id}
        // Moving to the Collection being viewed changes nothing.
        disabled={disabled || checked || (here && memberships === undefined)}
        aria-checked={memberships === undefined ? undefined : checked}
        onSelect={() => {
          onSelect(entry);
        }}
        className={rowClass}
        style={ink}
      >
        {memberships !== undefined && <Box checked={checked} />}
        <InkedPath collections={collections} entry={entry} />
        {here && !checked && (
          <span className="shrink-0 text-caption space-text">here</span>
        )}
        {checked && <span className="shrink-0 text-caption">Added</span>}
      </CommandItem>
    );
  };
  return (
    <Command shouldFilter={false} className="bg-transparent" label={label}>
      <CommandInput
        placeholder="Find a Collection"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList className="max-h-[min(20rem,var(--available-height))] p-1.5">
        <CommandEmpty>No matching Collections.</CommandEmpty>
        {member.length > 0 && (
          <>
            <CommandGroup
              heading={`In ${member.length} ${member.length === 1 ? "Collection" : "Collections"}`}
              className="**:[[cmdk-group-heading]]:tracking-caption **:[[cmdk-group-heading]]:uppercase"
            >
              {member.map(({ entry }) => row(entry))}
            </CommandGroup>
            {others.length > 0 && <CommandSeparator className="mx-1.5" />}
          </>
        )}
        {others.length > 0 && (
          <CommandGroup
            heading={memberships === undefined ? undefined : "Collections"}
            className="**:[[cmdk-group-heading]]:tracking-caption **:[[cmdk-group-heading]]:uppercase"
          >
            {others.map(({ entry }) => row(entry))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
};
