import { TextReader, ZipWriter } from "@zip.js/zip.js/lib/zip-core.js";

import { logger } from "@/server/logger.server";
import { getStoredOriginal } from "@/server/storage/storage.server";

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

type MissingAsset = Pick<
  ExportRecords["assets"][number],
  "id" | "path" | "filename"
>;

interface ZipExport {
  operation: string;
  failure: string;
  // Prefixes every entry, e.g. the package root folder.
  root?: string;
  format: string;
  manifest: object;
  markdown: (
    missingAssets: MissingAsset[]
  ) => Iterable<{ path: string; text: string }>;
  assets: ExportSnapshot["assets"];
}

const manifestChunks = function* manifestChunks(manifest: object) {
  let separator = "";
  yield "{";
  for (const [key, value] of Object.entries(manifest)) {
    yield `${separator}\n  ${JSON.stringify(key)}: `;
    separator = ",";
    if (Array.isArray(value)) {
      yield "[";
      let rowSeparator = "";
      for (const row of value) {
        yield `${rowSeparator}\n    ${JSON.stringify(row)}`;
        rowSeparator = ",";
      }
      yield rowSeparator ? "\n  ]" : "]";
    } else {
      yield JSON.stringify(value);
    }
  }
  yield "\n}\n";
};

const maxOpenObjects = 4;

const readAhead = function* readAhead(
  assets: ZipExport["assets"],
  signal: AbortSignal
) {
  const originals = assets.entries();
  const startNext = () => {
    const next = originals.next();
    if (next.done === true) {
      return [];
    }
    const [key, asset] = next.value;
    // Attach the error handler immediately, including for reads still queued.
    const opened = (async () => {
      try {
        return { file: await getStoredOriginal(key, signal) };
      } catch (error) {
        return { error };
      }
    })();
    return [{ asset, opened }];
  };
  const pending = Array.from({ length: maxOpenObjects }).flatMap(startNext);
  let next = pending.shift();
  while (next !== undefined) {
    yield next;
    pending.push(...startNext());
    next = pending.shift();
  }
};

const writeOriginals = async (
  zip: ZipWriter<unknown>,
  root: string,
  assets: ZipExport["assets"],
  signal: AbortSignal
) => {
  const missingAssets: MissingAsset[] = [];
  for (const { asset, opened } of readAhead(assets, signal)) {
    signal.throwIfAborted();
    const { id, path, filename, sha256 } = asset;
    // oxlint-disable-next-line eslint/no-await-in-loop -- Write queued originals in ZIP entry order.
    const result = await opened;
    if ("error" in result) {
      throw result.error;
    }
    const { file } = result;
    if (!file) {
      missingAssets.push({ id, path, filename });
      continue;
    }
    const digest = sha256 === null ? null : new Bun.CryptoHasher("sha256");
    const bytes =
      digest === null
        ? file.stream
        : file.stream.pipeThrough(
            new TransformStream<Uint8Array, Uint8Array>({
              transform(chunk, controller) {
                digest.update(chunk);
                controller.enqueue(chunk);
              },
            })
          );
    // oxlint-disable-next-line eslint/no-await-in-loop -- Keep a single ZIP entry in flight.
    const entry = await zip.add(`${root}${path}`, bytes, { signal });
    if (
      (file.size !== null && entry.uncompressedSize !== file.size) ||
      (digest !== null && digest.digest("hex") !== sha256)
    ) {
      throw new Error("An original file failed integrity verification.");
    }
  }
  return missingAssets;
};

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
  requestSignal: AbortSignal
) => {
  const output = new TransformStream<Uint8Array, Uint8Array>();
  const zip = new ZipWriter(output.writable, {
    useWebWorkers: false,
    preventClose: true,
    level: 0,
  });
  const downloads = new AbortController();
  const signal = AbortSignal.any([requestSignal, downloads.signal]);
  const write = async () => {
    try {
      const exportedAt = new Date().toISOString();
      const missingAssets = await writeOriginals(zip, root, assets, signal);
      for (const { path, text } of markdown(missingAssets)) {
        signal.throwIfAborted();
        // oxlint-disable-next-line eslint/no-await-in-loop -- Keep a single ZIP entry in flight.
        await zip.add(`${root}${path}`, new TextReader(text), { signal });
      }
      const encoder = new TextEncoder();
      const json = manifestChunks({
        format,
        version: 1,
        exportedAt,
        ...manifest,
        missingAssets,
      });
      await zip.add(
        `${root}manifest.json`,
        new ReadableStream<Uint8Array>({
          pull(controller) {
            const chunk = json.next();
            if (chunk.done === true) {
              controller.close();
            } else {
              controller.enqueue(encoder.encode(chunk.value));
            }
          },
        }),
        { signal }
      );
      await zip.close();
      await output.writable.close();
    } catch {
      logger.warn({ operation, code: "EXPORT_STREAM_FAILED" });
      await output.writable.abort(new Error(failure)).catch(() => null);
    } finally {
      downloads.abort();
    }
  };
  void write();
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
