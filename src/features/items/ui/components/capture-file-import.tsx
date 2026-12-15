import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { droppedFileImport } from "@/features/items/ui/forms/file-import";
import type {
  FileImportPreview,
  FileImportSource,
} from "@/features/items/ui/forms/file-import";

const ImportPaths = ({ title, paths }: { title: string; paths: string[] }) => (
  <div className="min-w-0 space-y-2">
    <h3 className="font-medium">
      {title} ({paths.length})
    </h3>
    {paths.length === 0 ? (
      <p className="text-sm text-muted-foreground">None</p>
    ) : (
      <ul
        aria-label={title}
        className="list-inside list-disc space-y-1 font-mono text-sm"
      >
        {paths.map((path) => (
          <li key={path} className="wrap-anywhere">
            {path}
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const CaptureFileImport = ({
  disabled,
  pending,
  preview,
  error,
  onSelect,
}: {
  disabled: boolean;
  pending: boolean;
  preview?: FileImportPreview;
  error?: string;
  onSelect: (source: FileImportSource) => void;
}) => {
  const folder = useRef<HTMLInputElement>(null);
  const archive = useRef<HTMLInputElement>(null);
  return (
    <div
      className="space-y-4 rounded-md border bg-background p-4"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled) {
          const source = droppedFileImport(event.dataTransfer);
          if (source) {
            onSelect(source);
          }
        }
      }}
    >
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
      {pending && <output>Preparing files…</output>}
      {error !== undefined && <p role="alert">{error}</p>}
      {preview && (
        <>
          {preview.includedPaths.length === 0 && (
            <output>No files to save.</output>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <ImportPaths title="Included files" paths={preview.includedPaths} />
            <ImportPaths title="Skipped files" paths={preview.skippedPaths} />
          </div>
        </>
      )}
    </div>
  );
};
