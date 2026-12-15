import type { DocumentCapture } from "@/features/items/schemas";

export type FileImportSource =
  | { kind: "directory"; entry: FileSystemDirectoryEntry }
  | { kind: "folder"; files: File[] }
  | { kind: "zip"; file: File }
  | { kind: "multiple" };

export interface FileImportPreview {
  title: string;
  content: DocumentCapture;
  includedPaths: string[];
  skippedPaths: string[];
}

export const isZipFile = (file: File) => /\.zip$/iu.test(file.name);

export const droppedFileImport = (
  transfer: DataTransfer
): FileImportSource | undefined => {
  const items = [...transfer.items].filter(({ kind }) => kind === "file");
  const directory = items
    .map((item) => item.webkitGetAsEntry?.())
    .find(
      (entry): entry is FileSystemDirectoryEntry => entry?.isDirectory === true
    );
  const files = [...transfer.files];
  const archive = files.find(isZipFile);
  if (!directory && !archive) {
    return undefined;
  }
  if (Math.max(items.length, files.length) > 1) {
    return { kind: "multiple" };
  }
  return directory
    ? { kind: "directory", entry: directory }
    : archive && { kind: "zip", file: archive };
};
