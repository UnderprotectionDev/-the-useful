import { TextReader, ZipWriter } from "@zip.js/zip.js/lib/zip-core.js";

import { logger } from "@/server/logger.server";
import { findStoredFile } from "@/server/storage/storage.server";

import type {
  ExportCollection,
  ExportItem,
  ExportRecords,
  ExportSnapshot,
} from "./export-snapshot.server";

export const exportHeaders = { "Cache-Control": "private, no-store" };

// Adds each format's file paths to the shared Collection and Item records.
export const withRecordPaths = <C extends object, I extends object>(
  records: ExportRecords,
  paths: {
    collection: (entry: ExportCollection) => C;
    item: (entry: ExportItem) => I;
  }
) => ({
  ...records,
  collections: records.collections.map((entry) => ({
    ...entry,
    ...paths.collection(entry),
  })),
  items: records.items.map((entry) => ({ ...entry, ...paths.item(entry) })),
});

interface ZipExport {
  operation: string;
  failure: string;
  // Prefixes every entry, e.g. the package root folder.
  root?: string;
  // Written as `manifest.json` after the shared format, version and time.
  format: string;
  manifest: object;
  markdown: Iterable<{ path: string; text: string }>;
  assets: ExportSnapshot["assets"];
}

// Streams the manifest and Markdown entries, then each private original once, into a ZIP. Original
// bytes go straight from storage to the response and are checked against their
// recorded size and SHA-256. A failure aborts the body before the ZIP's
// central directory is written.
const streamZip = (
  {
    operation,
    failure,
    root = "",
    format,
    manifest,
    markdown,
    assets,
  }: ZipExport,
  signal: AbortSignal
) => {
  const output = new TransformStream<Uint8Array, Uint8Array>();
  const zip = new ZipWriter(output.writable, {
    useWebWorkers: false,
    preventClose: true,
    level: 0,
  });
  const write = async () => {
    const manifestText = JSON.stringify(
      { format, version: 1, exportedAt: new Date().toISOString(), ...manifest },
      null,
      2
    );
    await zip.add(`${root}manifest.json`, new TextReader(`${manifestText}\n`), {
      signal,
    });
    for (const { path, text } of markdown) {
      signal.throwIfAborted();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Keep a single ZIP entry in flight.
      await zip.add(`${root}${path}`, new TextReader(text), { signal });
    }
    for (const [storageId, { path, sha256 }] of assets) {
      signal.throwIfAborted();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Read one private object at a time.
      const file = await findStoredFile(storageId);
      if (!file) {
        throw new Error("An original file is unavailable.");
      }
      const digest = sha256 === null ? null : new Bun.CryptoHasher("sha256");
      const bytes = file.stream().pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            digest?.update(chunk);
            controller.enqueue(chunk);
          },
        })
      );
      // oxlint-disable-next-line eslint/no-await-in-loop -- Keep a single ZIP entry in flight.
      const entry = await zip.add(`${root}${path}`, bytes, { signal });
      if (
        entry.uncompressedSize !== file.size ||
        (digest !== null && digest.digest("hex") !== sha256)
      ) {
        throw new Error("An original file failed integrity verification.");
      }
    }
    await zip.close();
    await output.writable.close();
  };
  void write().catch(async () => {
    logger.warn({ operation, code: "EXPORT_STREAM_FAILED" });
    await output.writable.abort(new Error(failure));
  });
  return output.readable;
};

export const zipResponse = (
  zip: ZipExport,
  filename: string,
  signal: AbortSignal
) =>
  new Response(streamZip(zip, signal), {
    headers: {
      ...exportHeaders,
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
