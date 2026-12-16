import { ChevronRight, FileIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { ContentNode } from "@/features/items/content/schema";
import { assetPath } from "@/features/items/content/serialization";

import { FilePreview } from "./file-preview";

type AssetNode = Extract<ContentNode, { type: "file" | "image" }>;
interface Folder {
  name: string;
  path: string;
  children: Entries;
}
type Entries = Map<string, Folder | AssetNode>;

const fileKey = ({ attrs: { assetId, relativePath, filename } }: AssetNode) =>
  `${assetId}/${relativePath ?? filename}`;

const groupFiles = (files: AssetNode[]) => {
  const root: Entries = new Map();
  for (const file of files) {
    const segments = file.attrs.relativePath?.split("/").slice(0, -1) ?? [];
    let entries = root;
    for (const [index, name] of segments.entries()) {
      const existing = entries.get(name);
      if (existing && "children" in existing) {
        entries = existing.children;
      } else {
        const folder: Folder = {
          name,
          path: segments.slice(0, index + 1).join("/"),
          children: new Map(),
        };
        entries.set(name, folder);
        entries = folder.children;
      }
    }
    entries.set(fileKey(file), file);
  }
  return root;
};

const row =
  "h-auto min-h-7 w-full justify-start text-start wrap-anywhere whitespace-normal";

const FileEntries = ({
  entries,
  entryPath,
  selected,
  onSelect,
}: {
  entries: Entries;
  entryPath?: string;
  selected: string | null;
  onSelect: (key: string) => void;
}) => (
  <ul className="space-y-1">
    {[...entries].map(([key, entry]) => (
      <li key={key}>
        {"children" in entry ? (
          <Collapsible defaultOpen={entryPath?.startsWith(`${entry.path}/`)}>
            <CollapsibleTrigger
              render={
                <Button variant="ghost" size="sm" className={`group ${row}`} />
              }
            >
              <ChevronRight
                aria-hidden="true"
                className="shrink-0 group-aria-expanded:rotate-90"
              />
              {entry.name}
            </CollapsibleTrigger>
            <CollapsibleContent className="pl-3">
              <FileEntries
                entries={entry.children}
                entryPath={entryPath}
                selected={selected}
                onSelect={onSelect}
              />
            </CollapsibleContent>
          </Collapsible>
        ) : (
          <Button
            variant={selected === key ? "secondary" : "ghost"}
            size="sm"
            className={row}
            aria-label={assetPath(entry.attrs)}
            aria-current={selected === key || undefined}
            onClick={() => {
              onSelect(key);
            }}
          >
            <FileIcon aria-hidden="true" className="shrink-0" />
            {entry.attrs.filename}
            {entryPath === assetPath(entry.attrs) && (
              <span className="ml-auto text-label text-muted-foreground">
                Entry
              </span>
            )}
          </Button>
        )}
      </li>
    ))}
  </ul>
);

export const FileTree = ({
  files,
  entryPath,
  actions,
}: {
  files: AssetNode[];
  entryPath?: string;
  actions: ReactNode;
}) => {
  const [selected, setSelected] = useState<string | null>(null);
  const file = files.find((entry) => fileKey(entry) === selected);
  return (
    <section aria-label="Files" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title font-semibold">Files</h2>
        {actions}
      </div>
      <Card>
        <CardContent className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="max-h-80 overflow-auto">
            <FileEntries
              entries={groupFiles(files)}
              entryPath={entryPath}
              selected={selected}
              onSelect={setSelected}
            />
          </div>
          {file ? (
            <FilePreview key={fileKey(file)} file={file} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Select a file to preview it.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
};
