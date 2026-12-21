import {
  Tree,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
  visibleTreeRows,
} from "@ui-sdk/react/tree";
import {
  ChevronRight,
  FileCode,
  FileIcon,
  FileText,
  FolderOpen,
  Image,
} from "lucide-react";
import { useState } from "react";

import type { ContentNode } from "@/features/items/content/schema";
import { assetPath } from "@/features/items/content/serialization";

export type StoredFile = Extract<ContentNode, { type: "file" | "image" }>;

export const fileKey = ({ attrs }: StoredFile) =>
  `file:${attrs.assetId}/${assetPath(attrs)}`;

interface Entry {
  value: string;
  label: string;
  children?: Entry[];
}

const groupFiles = (files: StoredFile[]) => {
  const entries: Entry[] = [];
  const folders = new Map<string, Entry[]>();
  for (const file of files) {
    const parts = assetPath(file.attrs).split("/").slice(0, -1);
    let siblings = entries;
    for (const [index, label] of parts.entries()) {
      const value = `folder:${parts.slice(0, index + 1).join("/")}`;
      let children = folders.get(value);
      if (children === undefined) {
        children = [];
        folders.set(value, children);
        siblings.push({ value, label, children });
      }
      siblings = children;
    }
    const value = fileKey(file);
    if (!siblings.some((entry) => entry.value === value)) {
      siblings.push({ value, label: file.attrs.filename });
    }
  }
  return { entries, folders };
};

export const StoredFileIcon = ({ file }: { file: StoredFile }) => {
  if (file.type === "image") {
    return <Image aria-hidden="true" className="size-3.5 shrink-0" />;
  }
  if (/\.(?:md|txt)$/iu.test(file.attrs.filename)) {
    return <FileText aria-hidden="true" className="size-3.5 shrink-0" />;
  }
  return file.attrs.filename.includes(".") ? (
    <FileCode aria-hidden="true" className="size-3.5 shrink-0" />
  ) : (
    <FileIcon aria-hidden="true" className="size-3.5 shrink-0" />
  );
};

const overview = "item-overview";

const FileRow = ({
  item: { value, label, children },
  file,
  entryPath,
}: {
  item: Entry;
  file?: StoredFile;
  entryPath?: string;
}) => {
  const path = file && assetPath(file.attrs);
  const entry = path !== undefined && path === entryPath;
  return (
    <TreeItem
      value={value}
      branch={children !== undefined}
      label={label}
      aria-label={
        value === overview
          ? `Item overview: ${label}`
          : `${path ?? label}${entry ? " · Entry file" : ""}`
      }
      className="outline-none"
    >
      <TreeItemLabel className="flex min-h-7 cursor-default items-center gap-2 rounded-sm pr-2 pl-[calc(8px+(var(--tree-level)-1)*16px)] text-label wrap-anywhere text-muted-foreground hover:bg-highlight data-selected:bg-selection data-selected:text-foreground [[role=treeitem]:focus-visible>&]:focus-ring">
        {children && (
          <>
            <TreeItemIndicator className="shrink-0 data-expanded:rotate-90">
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </TreeItemIndicator>
            <FolderOpen aria-hidden="true" className="size-3.5 shrink-0" />
          </>
        )}
        {file && (
          <span className="ml-[22px] flex shrink-0">
            <StoredFileIcon file={file} />
          </span>
        )}
        {label}
        {entry && (
          <span className="text-caption text-subtle-foreground">
            {" Entry file"}
          </span>
        )}
      </TreeItemLabel>
    </TreeItem>
  );
};

export const FileTree = ({
  files,
  title,
  selected,
  entryPath,
  onSelect,
}: {
  files: StoredFile[];
  title: string;
  selected: string | null;
  entryPath?: string;
  onSelect: (key: string | null) => void;
}) => {
  const byKey = new Map(files.map((file) => [fileKey(file), file]));
  const { entries, folders } = groupFiles(files);
  const [first] = entries;
  const [expanded, setExpanded] = useState(() => [overview, ...folders.keys()]);
  const root =
    entries.length === 1 && first?.children
      ? { ...first, value: overview }
      : { value: overview, label: title, children: entries };
  return (
    <Tree
      aria-label="Stored files"
      items={[root]}
      value={selected ?? overview}
      expanded={expanded}
      onExpandedChange={setExpanded}
      onValueChange={(value) => {
        if (value === overview) {
          onSelect(null);
        } else if (value !== null && byKey.has(value)) {
          onSelect(value);
        }
      }}
    >
      {visibleTreeRows([root], expanded).map(({ item }) => (
        <FileRow
          key={item.value}
          item={item}
          file={byKey.get(item.value)}
          entryPath={entryPath}
        />
      ))}
    </Tree>
  );
};
