import {
  captureFileCountLimit,
  captureFileSizeLimit,
  captureTotalFileSizeLimit,
  relativePath,
} from "@/features/assets/schemas";
import { draftFileAtPath } from "@/features/items/content/draft";

import { isZipFile } from "./file-import";
import type { FileImportPreview, FileImportSource } from "./file-import";

class FileImportError extends Error {
  override name = "FileImportError";
}

type ImportEntry = { path: string } & (
  | { directory: true }
  | { directory: false; size?: number; read: () => File | Promise<File> }
);

const directoryNames = new Set([".git", "node_modules", "__MACOSX"]);
const systemFiles = new Set([".git", ".DS_Store", "Thumbs.db"]);
const entryLimit = 10_000;
const sizeError =
  "Each file must be at most 25 MiB and the combined file size must be at most 100 MiB.";

const checkPath = (path: string) => {
  if (!relativePath.safeParse(path).success) {
    throw new FileImportError("Every file must have a valid relative path.");
  }
};

const skippedPath = ({ path, directory }: ImportEntry) => {
  const segments = path.split("/");
  const index = segments.findIndex(
    (part, position) =>
      (directory || position < segments.length - 1) && directoryNames.has(part)
  );
  if (index !== -1) {
    return `${segments.slice(0, index + 1).join("/")}/`;
  }
  const name = segments.at(-1) ?? "";
  return !directory && (systemFiles.has(name) || name.startsWith("._"))
    ? path
    : undefined;
};

const isDirectory = (
  entry: FileSystemEntry
): entry is FileSystemDirectoryEntry => entry.isDirectory;
const isFile = (entry: FileSystemEntry): entry is FileSystemFileEntry =>
  entry.isFile;

const directoryEntries = async function* directoryEntries(
  entry: FileSystemEntry,
  path: string,
  signal: AbortSignal
): AsyncGenerator<ImportEntry> {
  signal.throwIfAborted();
  if (isFile(entry)) {
    yield {
      path,
      directory: false,
      read: async () => {
        const { promise, resolve, reject } = Promise.withResolvers<File>();
        entry.file(resolve, reject);
        return await promise;
      },
    };
    return;
  }
  if (!isDirectory(entry)) {
    throw new FileImportError("Unable to read a folder entry.");
  }
  const folder: ImportEntry = { path, directory: true };
  yield folder;
  if (skippedPath(folder) !== undefined) {
    return;
  }
  const reader = entry.createReader();
  while (!signal.aborted) {
    const { promise, resolve, reject } =
      Promise.withResolvers<FileSystemEntry[]>();
    reader.readEntries(resolve, reject);
    // Directory entries arrive in batches and must be read from the same reader.
    // oxlint-disable-next-line no-await-in-loop
    const children = await promise;
    if (children.length === 0) {
      return;
    }
    for (const child of children) {
      yield* directoryEntries(child, `${path}/${child.name}`, signal);
    }
  }
  signal.throwIfAborted();
};

const pickedEntries = function* pickedEntries(
  files: File[]
): Generator<ImportEntry> {
  for (const file of files) {
    const path = file.webkitRelativePath;
    yield {
      path,
      directory: false,
      size: file.size,
      // A directory selection's File uses webkitRelativePath as its multipart filename.
      read: () =>
        new File([file], path.slice(path.lastIndexOf("/") + 1), {
          type: file.type,
        }),
    };
  }
};

const comparePaths = ([left]: [string, unknown], [right]: [string, unknown]) =>
  left < right ? -1 : Number(left > right);

const prepareEntries = async (
  title: string,
  entries: Iterable<ImportEntry> | AsyncIterable<ImportEntry>,
  signal: AbortSignal
): Promise<FileImportPreview> => {
  const included = new Map<string, File>();
  const skipped = new Set<string>();
  // A picked folder lists every file but no directories; a dropped folder
  // lists directories but does not enter skipped ones. Counting distinct
  // paths, with a skipped tree as one, gives both the same total.
  const examined = new Set<string>();
  let totalSize = 0;
  for await (const entry of entries) {
    signal.throwIfAborted();
    const { path } = entry;
    const excluded = skippedPath(entry);
    const segments = (excluded ?? path).replace(/\/$/u, "").split("/");
    for (const depth of segments.keys()) {
      examined.add(segments.slice(0, depth + 1).join("/"));
    }
    if (examined.size > entryLimit) {
      throw new FileImportError(
        "Choose a folder or ZIP with at most 10,000 entries."
      );
    }
    if (excluded !== undefined) {
      skipped.add(excluded);
      continue;
    }
    checkPath(path);
    if (!entry.directory) {
      if (included.size === captureFileCountLimit) {
        throw new FileImportError(
          `Include at most ${captureFileCountLimit} files.`
        );
      }
      if (
        [...included.keys()].some(
          (other) =>
            other === path ||
            other.startsWith(`${path}/`) ||
            path.startsWith(`${other}/`)
        )
      ) {
        throw new FileImportError(
          "Each included file must have a unique relative path."
        );
      }
      if (
        (entry.size ?? 0) > captureFileSizeLimit ||
        totalSize + (entry.size ?? 0) > captureTotalFileSizeLimit
      ) {
        throw new FileImportError(sizeError);
      }
      // Read one file at a time so ZIP entries are never decompressed concurrently.
      // oxlint-disable-next-line no-await-in-loop
      const file = await entry.read();
      totalSize += file.size;
      if (
        file.size > captureFileSizeLimit ||
        totalSize > captureTotalFileSizeLimit
      ) {
        throw new FileImportError(sizeError);
      }
      included.set(path, file);
    }
  }
  // oxlint-disable-next-line unicorn/no-array-sort -- This fresh array uses the ES2022 baseline.
  const ordered = [...included].sort(comparePaths);
  const drafts = ordered.map(([path, file]) => draftFileAtPath(file, path));
  return {
    title: title.slice(0, 120),
    content: {
      document: {
        version: 1,
        doc: { type: "doc", content: drafts.map(({ node }) => node) },
      },
      files: drafts.map(({ assetId, file }) => ({ assetId, file })),
    },
    includedPaths: ordered.map(([path]) => path),
    // oxlint-disable-next-line unicorn/no-array-sort -- This fresh array uses the ES2022 baseline.
    skippedPaths: [...skipped].sort(),
  };
};

const prepareZip = async (file: File, signal: AbortSignal) => {
  if (!isZipFile(file)) {
    throw new FileImportError("Choose a ZIP file.");
  }
  if (file.size > captureTotalFileSizeLimit) {
    throw new FileImportError("Choose a ZIP file at most 100 MiB.");
  }
  const { BlobReader, BlobWriter, ERR_UNSAFE_FILENAME, ZipReader } =
    await import("@zip.js/zip.js/lib/zip-core.js");
  const reader = new ZipReader(new BlobReader(file), {
    checkCrc32: true,
    checkOverlappingEntry: true,
    useWebWorkers: false,
    signal,
  });
  const zipEntries = async function* zipEntries(): AsyncGenerator<ImportEntry> {
    for await (const entry of reader.getEntriesGenerator()) {
      yield entry.directory
        ? { path: entry.filename.replace(/\/$/u, ""), directory: true }
        : {
            path: entry.filename,
            directory: false,
            size: entry.uncompressedSize,
            read: async () => {
              if (entry.encrypted || entry.symlink) {
                throw new FileImportError(
                  "Choose a ZIP without encrypted files or symbolic links."
                );
              }
              const blob = await entry.getData<Blob>(new BlobWriter());
              return new File([blob], entry.filename.split("/").at(-1) ?? "");
            },
          };
    }
  };
  try {
    return await prepareEntries(
      file.name.replace(/\.zip$/iu, ""),
      zipEntries(),
      signal
    );
  } catch (error) {
    if (error instanceof Error && error.message === ERR_UNSAFE_FILENAME) {
      throw new FileImportError("Every file must have a valid relative path.", {
        cause: error,
      });
    }
    throw error;
  } finally {
    await reader.close();
  }
};

export const prepareFileImport = async (
  source: FileImportSource,
  signal: AbortSignal
) => {
  if (source.kind === "multiple") {
    return "Import one folder or ZIP at a time.";
  }
  try {
    if (source.kind === "zip") {
      return await prepareZip(source.file, signal);
    }
    if (source.kind === "folder") {
      const title = source.files[0]?.webkitRelativePath.split("/")[0] ?? "";
      return await prepareEntries(title, pickedEntries(source.files), signal);
    }
    const { entry } = source;
    return await prepareEntries(
      entry.name,
      directoryEntries(entry, entry.name, signal),
      signal
    );
  } catch (error) {
    if (error instanceof FileImportError) {
      return error.message;
    }
    return source.kind === "zip"
      ? "Unable to read this ZIP. Choose a valid ZIP file."
      : "Unable to read this folder. Choose it again.";
  }
};
