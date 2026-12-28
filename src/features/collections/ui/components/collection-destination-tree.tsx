import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import {
  Check,
  ChevronRight,
  Folder,
  FolderPlus,
  Layers,
  Search,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  collectionLineage,
  collectionPath,
  matchCollections,
} from "@/features/collections/hierarchy";
import type { CollectionSummary } from "@/features/collections/schemas";
import { findFieldKeys } from "@/lib/find-field";

const topLevel = "top-level";
const draftValue = "new-collection";
const toggleChildrenValue = "toggle-children";
const previewChildCount = 3;

interface Destination {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  kind?: "draft" | "toggle";
  children?: Destination[];
}

const DestinationRows = ({
  items,
  rootIcon,
  match,
}: {
  match: string | undefined;
  items: Destination[];
  rootIcon: LucideIcon;
}) =>
  items.map(({ value, label, hint, disabled, kind, children }) => {
    let Icon = value === topLevel ? rootIcon : Folder;
    if (kind === "draft") {
      Icon = FolderPlus;
    }
    return (
      <TreeItem
        key={value}
        value={value}
        label={label}
        aria-label={label}
        aria-description={hint}
        disabled={disabled}
        data-first-match={value === match ? "" : undefined}
        className="group/destination outline-none"
      >
        <TreeItemLabel className="flex min-h-9 items-center gap-2 rounded-sm px-2 text-body-sm outline-none group-focus-visible/destination:focus-ring group-data-first-match/destination:bg-highlight hover:bg-highlight data-disabled:text-muted-foreground data-selected:bg-selection data-selected:font-semibold">
          {children ? (
            <TreeItemIndicator className="group/indicator -ml-1 grid size-5 place-items-center">
              <ChevronRight
                aria-hidden="true"
                className="size-3 group-data-expanded/indicator:rotate-90"
              />
            </TreeItemIndicator>
          ) : (
            <span className="-ml-1 w-5 shrink-0" />
          )}
          {kind !== "toggle" && (
            <Icon aria-hidden="true" className="size-4 shrink-0" />
          )}
          <span
            className={
              kind === "toggle"
                ? "text-caption text-muted-foreground"
                : "min-w-0 flex-1 wrap-anywhere"
            }
          >
            {label}
          </span>
          {hint !== undefined && (
            <span className="text-caption font-normal text-muted-foreground">
              {hint}
            </span>
          )}
          <Check
            aria-hidden="true"
            className="hidden size-3 shrink-0 [[data-selected]>&]:block"
          />
        </TreeItemLabel>
        {children && (
          <TreeGroup className="ml-4 border-l border-divider pl-1">
            <DestinationRows
              items={children}
              rootIcon={rootIcon}
              match={match}
            />
          </TreeGroup>
        )}
      </TreeItem>
    );
  });

// What Enter takes from the search field: the closest Collection the choice
// can go to, else the row for "no parent".
const enterMatch = (
  collections: CollectionSummary[],
  search: string,
  moving: CollectionSummary | undefined,
  matchesTopLevel: boolean
) =>
  matchCollections(collections, search).find(
    (entry) =>
      !collectionLineage(collections, entry).some(({ id }) => id === moving?.id)
  )?.id ?? (search.trim() !== "" && matchesTopLevel ? topLevel : undefined);

const topLevelRoot = { label: "Top level", hint: "Create as Space" };

export const CollectionDestinationTree = ({
  label,
  collections,
  initialParent,
  value,
  onChange,
  moving,
  draftName,
  root = topLevelRoot,
}: {
  // The row for "no parent": a Space for a new Collection, Inbox for capture.
  root?: { label: string; hint?: string; icon?: LucideIcon };
  label: string;
  collections: CollectionSummary[];
  initialParent?: CollectionSummary;
  value: string | null;
  onChange: (value: string | null) => void;
  moving?: CollectionSummary;
  draftName?: string;
}) => {
  const id = useId();
  const [search, setSearch] = useState("");
  const [showAllOf, setShowAllOf] = useState<string | null>(null);
  const term = search.trim().toLowerCase();
  const group = new Map<string | null, CollectionSummary[]>();
  for (const entry of collections) {
    const siblings = group.get(entry.parentId) ?? [];
    siblings.push(entry);
    group.set(entry.parentId, siblings);
  }
  const nested = (parentId: string | null): Destination[] => {
    const entries = group.get(parentId) ?? [];
    const compact =
      term === "" &&
      parentId !== null &&
      parentId === value &&
      moving === undefined;
    const showAll = parentId === showAllOf;
    const hasMore = compact && entries.length > previewChildCount;
    const visible =
      hasMore && !showAll ? entries.slice(0, previewChildCount) : entries;
    const rows = visible.flatMap<Destination>((entry) => {
      const disabled = entry.id === moving?.id;
      const children = disabled ? [] : nested(entry.id);
      if (
        term &&
        !children.length &&
        !collectionPath(collections, entry).toLowerCase().includes(term)
      ) {
        return [];
      }
      let hint: string | undefined;
      if (disabled) {
        hint = "Moving this Collection";
      } else if (moving?.parentId === entry.id) {
        hint = "Current parent";
      }
      return [
        {
          value: entry.id,
          label: entry.name,
          disabled,
          hint,
          children: children.length ? children : undefined,
        },
      ];
    });
    if (compact && draftName !== undefined) {
      rows.unshift({
        value: draftValue,
        label: draftName,
        hint: "New",
        disabled: true,
        kind: "draft",
      });
    }
    if (hasMore) {
      rows.push({
        value: toggleChildrenValue,
        label: showAll
          ? "Show fewer"
          : `Show ${entries.length - previewChildCount} more`,
        kind: "toggle",
      });
    }
    return rows;
  };
  const matches = nested(null);
  const matchesTopLevel = root.label.toLowerCase().includes(term);
  const items: Destination[] =
    matches.length || matchesTopLevel
      ? [
          {
            value: topLevel,
            label: root.label,
            hint: moving ? undefined : root.hint,
            children: matches.length ? matches : undefined,
          },
        ]
      : [];
  const initialPath = initialParent
    ? collectionLineage(collections, initialParent)
    : [];
  const [expanded, setExpanded] = useState(() => [
    topLevel,
    ...initialPath.map((entry) => entry.id),
  ]);
  const filteredExpansion = term
    ? items.flatMap(function branches(node): string[] {
        return node.children
          ? [node.value, ...node.children.flatMap(branches)]
          : [];
      })
    : undefined;

  const match = enterMatch(collections, search, moving, matchesTopLevel);
  const choose = (next: string) => {
    onChange(next === topLevel ? null : next);
    if (term === "" && moving !== undefined) {
      return;
    }
    const selected = collections.find((entry) => entry.id === next);
    if (selected) {
      const ancestors = collectionLineage(collections, selected).slice(
        0,
        moving === undefined ? undefined : -1
      );
      setExpanded((previous) => [
        ...new Set([
          ...previous,
          topLevel,
          ...ancestors.map(({ id: ancestor }) => ancestor),
        ]),
      ]);
    }
  };

  return (
    <div data-find="" className="space-y-2">
      <Label id={id} htmlFor={`${id}-search`}>
        {label}
      </Label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 size-3.5 text-muted-foreground"
        />
        <Input
          id={`${id}-search`}
          type="search"
          placeholder="Find a Collection"
          className="h-[38px] bg-background pl-9"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          onKeyDown={findFieldKeys(() => {
            if (match !== undefined) {
              choose(match);
            }
          })}
        />
      </div>
      {items.length ? (
        <Tree
          aria-labelledby={id}
          items={items}
          value={value ?? topLevel}
          key={term}
          defaultExpanded={filteredExpansion}
          expanded={term === "" ? expanded : undefined}
          onExpandedChange={term === "" ? setExpanded : undefined}
          expandOnPress={false}
          onValueChange={(next) => {
            if (next === null) {
              return;
            }
            if (next === toggleChildrenValue) {
              setShowAllOf((previous) => (previous === value ? null : value));
              return;
            }
            choose(next);
          }}
        >
          <DestinationRows
            items={items}
            rootIcon={root.icon ?? Layers}
            match={match}
          />
        </Tree>
      ) : (
        <output className="block py-2 text-body-sm text-muted-foreground">
          No matching Collections.
        </output>
      )}
    </div>
  );
};
