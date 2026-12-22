import {
  Tree,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import { ChevronRight, FileText, Folder, FolderOpen, Link } from "lucide-react";
import type { CSSProperties } from "react";

import type { PackageNode } from "@/features/export/package-tree";
import type { PackageItem } from "@/features/export/schemas";
import { cn } from "@/lib/utils";

import { CodeMinimap } from "./code-minimap";

const depthStyle = (depth: number): CSSProperties & { "--depth": number } => ({
  "--depth": depth,
});

const RowThumbnail = ({ item }: { item: PackageItem }) => {
  if (item.previewAssetId !== null) {
    return (
      <img
        alt=""
        loading="lazy"
        src={`/api/assets/${item.previewAssetId}?view=thumbnail`}
        className="h-4 w-5 rounded-[3px] bg-card object-cover"
      />
    );
  }
  if (item.preview.code !== null) {
    return (
      <span className="block h-4 w-5 overflow-hidden rounded-[3px] bg-code inset-ring-1 inset-ring-border-raised">
        <CodeMinimap
          code={item.preview.code}
          viewBox="0 2.8 28 22.4"
          className="h-4 w-5"
        />
      </span>
    );
  }
  return <FileText aria-hidden="true" className="size-4" />;
};

interface PackageRow {
  node: PackageNode;
  depth: number;
  // The depths of the folders whose guide lines cross this row.
  guides: number[];
}

// UI SDK's visibleTreeRows indents every level; a fold keeps its rows at the
// level they belong to.
const visibleRows = (
  node: PackageNode,
  expanded: string[],
  depth: number,
  guides: number[]
): PackageRow[] => [
  { node, depth, guides },
  ...(expanded.includes(node.value) ? (node.children ?? []) : []).flatMap(
    (child) =>
      node.kind === "more"
        ? visibleRows(child, expanded, depth, guides)
        : visibleRows(child, expanded, depth + 1, [...guides, depth])
  ),
];

const Row = ({
  node: { value, label, kind, copy, children },
  depth,
  guides,
  expanded,
  isShared,
}: PackageRow & {
  expanded: boolean;
  isShared: boolean;
}) => {
  const branch = children !== undefined && children.length > 0;
  const FolderIcon = branch && expanded ? FolderOpen : Folder;
  const archived = copy?.item.lifecycle === "archived";
  const description = [isShared && "In several folders", archived && "Archived"]
    .filter(Boolean)
    .join(" · ");
  return (
    <TreeItem
      value={value}
      branch={branch}
      label={label}
      aria-label={label}
      aria-description={description || undefined}
      style={depthStyle(depth)}
      className="relative outline-none"
    >
      {guides.map((guide) => (
        <span
          key={guide}
          aria-hidden="true"
          style={depthStyle(guide)}
          className="pointer-events-none absolute inset-y-0 left-[calc(12px+var(--depth)*16px)] z-1 w-px bg-border-raised"
        />
      ))}
      <TreeItemLabel className="flex h-8 cursor-default items-center rounded-sm pr-1 pl-[calc(4px+var(--depth)*16px)] text-body-sm leading-5 hover:bg-highlight data-selected:bg-highlight data-selected:font-semibold [[role=treeitem]:focus-visible>&]:focus-ring [[role=treeitem]:focus-visible>&]:-outline-offset-2">
        <span className="flex w-4 shrink-0 justify-center text-muted-foreground">
          {branch && (
            <TreeItemIndicator className="data-expanded:rotate-90">
              <ChevronRight aria-hidden="true" className="size-3" />
            </TreeItemIndicator>
          )}
        </span>
        {kind !== "more" && (
          <span className="flex w-[22px] shrink-0 justify-center text-muted-foreground [&_svg]:stroke-[1.6]">
            {kind === "folder" && (
              <FolderIcon aria-hidden="true" className="size-4" />
            )}
            {copy && <RowThumbnail item={copy.item} />}
          </span>
        )}
        <span
          title={label}
          className={cn(
            "min-w-0 flex-1 truncate pl-1.5",
            (kind === "more" || archived) && "text-muted-foreground"
          )}
        >
          {label}
        </span>
        {isShared && (
          <Link
            aria-hidden="true"
            className="size-4 shrink-0 text-(--space-ink)"
          />
        )}
      </TreeItemLabel>
    </TreeItem>
  );
};

export const PackageTree = ({
  root,
  shared,
  inspected,
  expanded,
  onExpandedChange,
  onInspect,
}: {
  root: PackageNode;
  shared: ReadonlySet<string>;
  inspected: string | null;
  expanded: string[];
  onExpandedChange: (expanded: string[]) => void;
  onInspect: (value: string) => void;
}) => (
  <Tree
    aria-label="Package folders"
    items={[root]}
    value={inspected}
    expanded={expanded}
    onExpandedChange={onExpandedChange}
    onValueChange={(value) => {
      // Folders and folds only expand; a value with a copy is inspected.
      if (value !== null) {
        onInspect(value);
      }
    }}
    className="flex flex-col"
  >
    {visibleRows(root, expanded, 0, []).map((row) => (
      <Row
        key={row.node.value}
        {...row}
        expanded={expanded.includes(row.node.value)}
        isShared={
          row.node.copy !== undefined && shared.has(row.node.copy.item.id)
        }
      />
    ))}
  </Tree>
);
