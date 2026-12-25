import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemCheckbox,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import { Check, ChevronRight, Layers } from "lucide-react";
import type { CSSProperties } from "react";

import {
  collectionLineage,
  collectionPath,
  spaceColor,
} from "@/features/collections/public";
import type { CollectionSummary } from "@/features/collections/schemas";
import { cn } from "@/lib/utils";

export const libraryScope = "library";

interface SearchNode {
  value: string;
  label: string;
  path: string;
  children?: SearchNode[];
}

export const SearchPath = ({
  path,
  name = path,
}: {
  path: string;
  name?: string;
}) => {
  const ink: CSSProperties & { "--space-ink": string } = {
    "--space-ink": spaceColor(path.split(" / ")[0] ?? ""),
  };
  return (
    <span
      style={ink}
      className="inline-flex min-w-0 items-baseline gap-2 text-(--space-ink)"
    >
      <span
        aria-hidden="true"
        className="inline-block size-2 shrink-0 rounded-[2px] bg-(--space-ink)"
      />
      <span className="min-w-0 wrap-anywhere">{name}</span>
    </span>
  );
};

const Rows = ({
  nodes,
  checkable,
  match,
}: {
  match: string | undefined;
  nodes: SearchNode[];
  checkable: boolean;
}) =>
  nodes.map(({ value, label, path, children }) => (
    <TreeItem
      key={value}
      value={value}
      label={label}
      aria-description={path}
      data-first-match={value === match ? "" : undefined}
      className="group/scope outline-none"
    >
      <TreeItemLabel
        className={cn(
          "flex min-h-8 items-center gap-2 rounded-sm px-2 text-body-sm group-focus-visible/scope:focus-ring group-data-first-match/scope:bg-highlight hover:bg-highlight",
          !checkable && "data-selected:bg-selection data-selected:font-semibold"
        )}
      >
        {children ? (
          <TreeItemIndicator className="group/branch grid size-5 shrink-0 place-items-center text-subtle-foreground">
            <ChevronRight
              aria-hidden="true"
              className="size-3 group-data-expanded/branch:rotate-90"
            />
          </TreeItemIndicator>
        ) : (
          <span className="w-5 shrink-0" />
        )}
        {checkable && (
          <TreeItemCheckbox className="group/check grid size-4 shrink-0 place-items-center rounded-xs border border-input data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground">
            <Check
              aria-hidden="true"
              className="hidden size-3 group-data-checked/check:block"
            />
          </TreeItemCheckbox>
        )}
        {value === libraryScope && (
          <Layers aria-hidden="true" className="size-3.5" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {checkable || value === libraryScope ? (
            label
          ) : (
            <SearchPath path={path} name={label} />
          )}
        </span>
        {!checkable && (
          <Check
            aria-hidden="true"
            className="invisible size-3.5 shrink-0 [[data-selected]>&]:visible"
          />
        )}
      </TreeItemLabel>
      {children && (
        <TreeGroup className="pl-4">
          <Rows nodes={children} checkable={checkable} match={match} />
        </TreeGroup>
      )}
    </TreeItem>
  ));

export const SearchCollectionTree = ({
  collections,
  scope,
  filter,
  onScope,
  onFilter,
  term = "",
  match,
}: {
  collections: CollectionSummary[];
  scope?: string;
  filter?: string[];
  onScope?: (id: string) => void;
  onFilter?: (ids: string[]) => void;
  term?: string;
  // The row Enter takes from the field above.
  match?: string;
}) => {
  const checkable = onFilter !== undefined;
  const groups = new Map<string | null, CollectionSummary[]>();
  for (const entry of collections) {
    const group = groups.get(entry.parentId) ?? [];
    group.push(entry);
    groups.set(entry.parentId, group);
  }
  const query = term.trim().toLowerCase();
  const expanded: string[] = [];
  const root = checkable ? (scope ?? null) : null;
  const build = (id: string | null): SearchNode[] =>
    (groups.get(id) ?? []).flatMap((entry) => {
      const children = build(entry.id);
      const path = collectionPath(collections, entry);
      if (children.length === 0 && !path.toLowerCase().includes(query)) {
        return [];
      }
      if (children.length > 0 && query) {
        expanded.push(entry.id);
      }
      return [
        {
          value: entry.id,
          label: entry.name,
          path,
          children: children.length ? children : undefined,
        },
      ];
    });
  const nodes = build(root);
  if (!checkable) {
    nodes.unshift({ value: libraryScope, label: "Library", path: "Library" });
  }
  const current = collections.find(({ id }) => id === scope);
  if (!query && current) {
    expanded.push(
      ...collectionLineage(collections, current).map(({ id }) => id)
    );
  }

  return nodes.length ? (
    <Tree
      key={query}
      aria-label={checkable ? "Collection filters" : "Search scope"}
      items={nodes}
      value={checkable ? null : (scope ?? libraryScope)}
      expandOnPress={false}
      defaultExpanded={expanded}
      checkable={checkable}
      mode={checkable ? "none" : "single"}
      checkStrategy="independent"
      checked={filter}
      onCheckedChange={onFilter}
      onValueChange={(value) => {
        if (value !== null) {
          onScope?.(value);
        }
      }}
      className="max-h-64 overflow-y-auto p-1.5"
    >
      <Rows nodes={nodes} checkable={checkable} match={match} />
    </Tree>
  ) : (
    <p className="p-3 text-body-sm text-muted-foreground">
      No matching Collections.
    </p>
  );
};
