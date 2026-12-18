import {
  BanIcon,
  CheckIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  ShieldIcon,
} from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CaptureKindBar } from "@/features/items/ui/components/capture-document";
import { formatFileSize } from "@/features/items/ui/forms/capture-kind";
import { droppedFileImport } from "@/features/items/ui/forms/file-import";
import type {
  FileImportPreview,
  FileImportSource,
} from "@/features/items/ui/forms/file-import";

interface TreeRow {
  path: string;
  name: string;
  depth: number;
  folder: boolean;
  detail?: string;
}

// Folders first at each level, then files, each in path order.
const treeRows = (paths: string[], sizes: Map<string, number>) => {
  const rows: TreeRow[] = [];
  const walk = (prefix: string, entries: string[][], depth: number) => {
    const folders = new Map<string, string[][]>();
    const files: string[] = [];
    for (const segments of entries) {
      const [head, ...rest] = segments;
      if (head === undefined) {
        continue;
      }
      if (rest.length === 0) {
        files.push(head);
      } else {
        folders.set(head, [...(folders.get(head) ?? []), rest]);
      }
    }
    for (const [name, children] of folders) {
      const count = children.length;
      rows.push({
        path: `${prefix}${name}/`,
        name: `${name}/`,
        depth,
        folder: true,
        detail:
          depth === 0
            ? undefined
            : `${count} ${count === 1 ? "file" : "files"}`,
      });
      walk(`${prefix}${name}/`, children, depth + 1);
    }
    for (const name of files) {
      const size = sizes.get(`${prefix}${name}`);
      rows.push({
        path: `${prefix}${name}`,
        name,
        depth,
        folder: false,
        detail: size === undefined ? undefined : formatFileSize(size),
      });
    }
  };
  walk(
    "",
    paths.map((path) => path.split("/")),
    0
  );
  return rows;
};

const skipReason = (path: string) => {
  const name = path.replace(/\/$/u, "").split("/").at(-1) ?? "";
  if (name === "node_modules") {
    return "Dependencies, reinstallable";
  }
  if (name === ".git") {
    return "Version control";
  }
  if (name === "__MACOSX") {
    return "Archive metadata";
  }
  return "System file";
};

const commonRoot = (paths: string[]) => {
  const [first] = paths;
  const root =
    first?.includes("/") === true ? `${first.split("/")[0]}/` : undefined;
  return root !== undefined && paths.every((path) => path.startsWith(root))
    ? root
    : undefined;
};

const importFileSizes = (preview: FileImportPreview) => {
  const bytes = new Map(
    preview.content.files.map(({ assetId, file }) => [assetId, file.size])
  );
  const sizes = new Map<string, number>();
  for (const node of preview.content.document.doc.content) {
    const attrs = "attrs" in node ? node.attrs : undefined;
    const path =
      attrs && "relativePath" in attrs ? attrs.relativePath : undefined;
    const size = bytes.get(attrs && "assetId" in attrs ? attrs.assetId : "");
    if (typeof path === "string" && size !== undefined) {
      sizes.set(path, size);
    }
  }
  return sizes;
};

const sourceName = (
  source: FileImportSource | undefined,
  preview?: FileImportPreview
) => {
  if (source?.kind === "zip") {
    return source.file.name;
  }
  return preview
    ? (commonRoot(preview.includedPaths) ?? `${preview.title}/`)
    : "";
};

const ImportPreview = ({ preview }: { preview: FileImportPreview }) => {
  const sizes = importFileSizes(preview);
  const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  const root = commonRoot([...preview.includedPaths, ...preview.skippedPaths]);
  const rows = treeRows(preview.includedPaths, sizes);
  const count = preview.includedPaths.length;
  return (
    <>
      <div className="flex flex-col items-start gap-6 md:flex-row">
        <section
          aria-label="Included files"
          className="flex w-full min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-border"
        >
          <header className="flex h-11 shrink-0 items-center gap-2 border-b border-divider bg-accent px-4">
            <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
            <h3 className="text-sm font-bold text-foreground">Included</h3>
            <span className="flex-1" />
            <span className="font-mono text-xs text-muted-foreground">
              {count} {count === 1 ? "file" : "files"} · {formatFileSize(total)}
            </span>
          </header>
          {count === 0 ? (
            <output className="px-4 py-3 text-sm text-muted-foreground">
              No files to save.
            </output>
          ) : (
            <ul className="flex flex-col py-2">
              {rows.map((row) => {
                const Icon = row.folder ? FolderIcon : FileIcon;
                return (
                  <li
                    key={row.path}
                    className="flex h-[34px] shrink-0 items-center gap-2.5 pr-4"
                    style={{ paddingLeft: 16 + row.depth * 24 }}
                    aria-label={row.folder ? undefined : row.path}
                  >
                    <Icon
                      aria-hidden="true"
                      className={
                        row.folder
                          ? "size-3.5 text-muted-foreground"
                          : "size-3.5 text-subtle-foreground"
                      }
                    />
                    <span
                      className={`min-w-0 flex-1 truncate font-mono text-sm text-foreground ${row.depth === 0 && row.folder ? "font-semibold" : ""}`}
                    >
                      {row.name}
                    </span>
                    <span className="w-16 shrink-0 text-right font-mono text-xs text-subtle-foreground">
                      {row.detail}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section
          aria-label="Skipped files"
          className="flex w-full shrink-0 flex-col overflow-hidden rounded-lg border border-dashed border-border-raised md:w-58"
        >
          <header className="flex h-11 shrink-0 items-center gap-2 border-b border-divider px-4">
            <BanIcon
              aria-hidden="true"
              className="size-3.5 text-subtle-foreground"
            />
            <h3 className="text-sm font-bold text-muted-foreground">Skipped</h3>
            <span className="flex-1" />
            <span className="font-mono text-xs text-subtle-foreground">
              {preview.skippedPaths.length}
            </span>
          </header>
          {preview.skippedPaths.length === 0 ? (
            <p className="px-4 py-3 text-xs text-subtle-foreground">None</p>
          ) : (
            <ul className="flex flex-col py-2">
              {preview.skippedPaths.map((path) => (
                <li key={path} className="flex flex-col gap-0.5 px-4 py-2">
                  <span className="font-mono text-sm wrap-anywhere text-muted-foreground">
                    {root !== undefined && path !== root
                      ? path.slice(root.length)
                      : path}
                  </span>
                  <span className="text-xs text-subtle-foreground">
                    {skipReason(path)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {count > 0 && (
        <p className="flex items-center gap-2 px-1 text-xs text-subtle-foreground">
          <ShieldIcon aria-hidden="true" className="size-3.5 shrink-0" />
          Save {count} {count === 1 ? "file" : "files"} as one Item. If any file
          fails, nothing is saved.
        </p>
      )}
    </>
  );
};

// The folder or ZIP bar, the chooser before a source exists, and what will be
// included or skipped once it has been read.
export const CaptureFileImport = ({
  disabled,
  pending,
  source,
  preview,
  error,
  onSelect,
}: {
  disabled: boolean;
  pending: boolean;
  source?: FileImportSource;
  preview?: FileImportPreview;
  error?: string;
  onSelect: (source: FileImportSource) => void;
}) => {
  const folder = useRef<HTMLInputElement>(null);
  const archive = useRef<HTMLInputElement>(null);
  const entries = preview
    ? preview.includedPaths.length + preview.skippedPaths.length
    : 0;
  let status: string | undefined;
  if (pending) {
    status = "Reading…";
  } else if (preview) {
    status = `Read ${entries} ${entries === 1 ? "entry" : "entries"}`;
  }
  const choose = (
    <div className="flex flex-wrap gap-2">
      <input
        ref={folder}
        type="file"
        webkitdirectory=""
        hidden
        aria-label="Choose folder"
        disabled={disabled}
        onChange={({ currentTarget: input }) => {
          if (input.files && input.files.length > 0) {
            onSelect({ kind: "folder", files: [...input.files] });
            input.value = "";
          }
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => folder.current?.click()}
      >
        Choose folder
      </Button>
      <input
        ref={archive}
        type="file"
        accept=".zip,application/zip"
        hidden
        aria-label="Choose ZIP"
        disabled={disabled}
        onChange={({ currentTarget: input }) => {
          const file = input.files?.[0];
          if (file) {
            onSelect({ kind: "zip", file });
            input.value = "";
          }
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => archive.current?.click()}
      >
        Choose ZIP
      </Button>
    </div>
  );
  return (
    <div
      className="flex flex-col gap-6"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled) {
          const next = droppedFileImport(event.dataTransfer);
          if (next) {
            onSelect(next);
          }
        }
      }}
    >
      {source === undefined || source.kind === "multiple" ? (
        <div className="flex flex-col items-start gap-4 rounded-lg border border-dashed border-border-raised bg-background p-6">
          <FolderOpenIcon
            aria-hidden="true"
            className="size-5 text-muted-foreground"
          />
          <div className="flex flex-col gap-1">
            <h3 className="text-title/5.5 font-bold text-foreground">
              Choose or drop one folder or ZIP
            </h3>
            <p className="text-body-sm text-muted-foreground">
              Its files are saved as one Item with their original relative
              paths. Dependencies, version control and system files are skipped.
            </p>
          </div>
          {choose}
        </div>
      ) : (
        <CaptureKindBar
          kind={source.kind === "zip" ? "ZIP" : "Folder"}
          label={
            <span className="font-mono text-foreground">
              {sourceName(source, preview)}
            </span>
          }
          status={
            pending ? (
              <>
                <Spinner aria-hidden="true" className="size-3.5" />
                {status}
              </>
            ) : (
              status
            )
          }
          done={preview !== undefined}
        />
      )}
      {error !== undefined && (
        <div className="flex flex-col items-start gap-3 text-sm">
          <p role="alert" className="text-destructive">
            {error}
          </p>
          {source !== undefined && source.kind !== "multiple" && choose}
        </div>
      )}
    </div>
  );
};

export { ImportPreview };
