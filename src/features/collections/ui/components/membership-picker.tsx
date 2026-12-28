import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import { Check, ChevronRight, Folder, Plus, Search } from "lucide-react";
import { useState } from "react";
import type { ReactNode, Ref } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  collectionPath,
  matchCollections,
} from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { spaceColor } from "@/features/collections/space-color";
import { findFieldKeys } from "@/lib/find-field";
import { cn } from "@/lib/utils";

interface PickerRow {
  value: string;
  label: string;
  space: boolean;
  member: boolean;
  children?: PickerRow[];
}

const PickerRows = ({
  rows,
  match,
}: {
  rows: PickerRow[];
  match: string | undefined;
}) =>
  rows.map(({ value, label, space, member, children }) => (
    <TreeItem
      key={value}
      value={value}
      label={label}
      aria-label={label}
      aria-description={member ? "Added" : undefined}
      data-first-match={value === match ? "" : undefined}
      className="group/row outline-none"
    >
      <TreeItemLabel
        className={cn(
          "flex h-8 items-center rounded-sm px-2 text-body-sm outline-none group-focus-visible/row:focus-ring group-data-first-match/row:bg-highlight",
          !member && "group-focus-visible/row:bg-highlight hover:bg-highlight",
          "pl-[calc(0.5rem+(var(--tree-level)-1)*1rem)]"
        )}
      >
        {children ? (
          <TreeItemIndicator className="group/indicator grid size-4 shrink-0 place-items-center text-muted-foreground">
            <ChevronRight
              aria-hidden="true"
              className="size-3 group-data-expanded/indicator:rotate-90"
            />
          </TreeItemIndicator>
        ) : (
          <span className="size-4 shrink-0" />
        )}
        <span className="grid size-4 shrink-0 place-items-center">
          {space ? (
            <span
              aria-hidden="true"
              style={{ backgroundColor: spaceColor(label) }}
              className="size-2 rounded-[2px]"
            />
          ) : (
            <Folder
              aria-hidden="true"
              className="size-[15px] text-muted-foreground"
            />
          )}
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate pl-2",
            space && "font-semibold"
          )}
        >
          {label}
        </span>
        <span className="flex h-7 w-[72px] shrink-0 items-center justify-end">
          {member ? (
            <span className="flex items-center gap-1 pr-2.5 text-caption text-subtle-foreground">
              <Check aria-hidden="true" className="size-3" strokeWidth={2} />
              Added
            </span>
          ) : (
            <span className="hidden h-7 items-center gap-1.5 px-2.5 font-medium group-hover/row:flex group-focus-visible/row:flex group-data-first-match/row:flex group-data-pending/row:flex">
              <Plus aria-hidden="true" className="size-3.5" />
              Add
            </span>
          )}
        </span>
      </TreeItemLabel>
      {children && (
        <TreeGroup>
          <PickerRows rows={children} match={match} />
        </TreeGroup>
      )}
    </TreeItem>
  ));

// The Add to Collection popover (Paper 06.1, also Derive's Destination): a plain Collection
// tree; members show Added, any other row adds this Item on press. It stays
// open so several Collections can be added in one go.
export const MembershipPicker = ({
  collections,
  memberIds,
  trigger,
  triggerRef,
  triggerClassName = "mt-2 self-start data-popup-open:bg-primary-pressed",
  triggerVariant = "default",
  disabled,
  onCreateNew,
  onAdd,
}: {
  triggerRef?: Ref<HTMLButtonElement>;
  triggerClassName?: string;
  triggerVariant?: "default" | "ghost";
  collections: CollectionSummary[];
  memberIds: string[];
  trigger: ReactNode;
  disabled: boolean;
  // Offers New Collection… beside Close; the picker closes first.
  onCreateNew?: () => void;
  onAdd: (collectionId: string) => Promise<unknown>;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const members = new Set(memberIds);
  const children = new Map<string | null, CollectionSummary[]>();
  for (const entry of collections) {
    const siblings = children.get(entry.parentId) ?? [];
    siblings.push(entry);
    children.set(entry.parentId, siblings);
  }
  const rows = (parentId: string | null): PickerRow[] =>
    (children.get(parentId) ?? []).flatMap((entry) => {
      const nested = rows(entry.id);
      if (
        term !== "" &&
        nested.length === 0 &&
        !collectionPath(collections, entry).toLowerCase().includes(term)
      ) {
        return [];
      }
      return [
        {
          value: entry.id,
          label: entry.name,
          space: parentId === null,
          member: members.has(entry.id),
          children: nested.length > 0 ? nested : undefined,
        },
      ];
    });
  const tree = rows(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const allBranches = tree.flatMap(function branches(row): string[] {
    return row.children ? [row.value, ...row.children.flatMap(branches)] : [];
  });
  // What Enter in the search field adds.
  const match = matchCollections(collections, search).find(
    ({ id }) => !members.has(id)
  )?.id;
  const close = () => {
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSearch("");
          // Paper opens every branch so the whole hierarchy is visible.
          setExpanded(allBranches);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            ref={triggerRef}
            variant={triggerVariant}
            className={triggerClassName}
          />
        }
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        aria-label="Add to Collection"
        align="start"
        data-find=""
        className="w-[347px] gap-0 overflow-hidden rounded-md border border-border-raised p-0 text-label shadow-[0_12px_32px_#00000073,0_2px_6px_#0000004d]"
      >
        <div className="border-b border-divider p-2.5">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-[9px] left-2.5 size-3.5 text-muted-foreground"
            />
            <input
              type="search"
              aria-label="Search Collections"
              placeholder="Search Collections…"
              className="h-8 w-full rounded-sm bg-background pr-2.5 pl-8 text-body-sm text-foreground shadow-[inset_0_0_0_1px_var(--color-border-strong)] outline-none placeholder:text-subtle-foreground focus-visible:focus-ring"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
              onKeyDown={findFieldKeys(() => {
                if (match !== undefined) {
                  void onAdd(match);
                }
              })}
            />
          </div>
        </div>
        <div className="h-[364px] overflow-y-auto py-1.5 pr-3 pl-1.5">
          {tree.length > 0 ? (
            <Tree
              aria-label="Collections"
              items={tree}
              value={null}
              // Pressing a row adds a Membership; it never selects.
              onValueChange={(_, details) => {
                details.cancel();
              }}
              key={term}
              expanded={term === "" ? expanded : allBranches}
              onExpandedChange={term === "" ? setExpanded : undefined}
              expandOnPress={false}
              onAction={async (value) => {
                if (!members.has(value)) {
                  await onAdd(value);
                }
              }}
            >
              <PickerRows rows={tree} match={match} />
            </Tree>
          ) : (
            <output className="block px-2 py-2 text-body-sm text-muted-foreground">
              No matching Collections.
            </output>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-divider p-1.5 pr-3">
          <div className="flex min-w-0 flex-1">
            {onCreateNew && (
              <Button
                variant="ghost"
                className="flex-1 justify-start px-2 font-normal text-muted-foreground"
                onClick={() => {
                  close();
                  onCreateNew();
                }}
              >
                <Plus aria-hidden="true" />
                New Collection…
              </Button>
            )}
          </div>
          <Button variant="ghost" className="font-medium" onClick={close}>
            Close
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
