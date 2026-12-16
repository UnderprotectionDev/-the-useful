import { TextReader, ZipWriter } from "@zip.js/zip.js/lib/zip-core.js";

import { getOwner } from "@/server/access/owner.server";
import { logger } from "@/server/logger.server";
import { findStoredFile } from "@/server/storage/storage.server";

import { exportMarkdown } from "./export-markdown.server";
import { readExportSnapshot } from "./export-snapshot.server";

const headers = { "Cache-Control": "private, no-store" };
const unavailableMessage = "Unable to download the Library export. Try again.";

const streamExport = (
  { manifest, assets }: Awaited<ReturnType<typeof readExportSnapshot>>,
  signal: AbortSignal
) => {
  const output = new TransformStream<Uint8Array, Uint8Array>();
  const zip = new ZipWriter(output.writable, {
    useWebWorkers: false,
    preventClose: true,
    level: 0,
  });
  const write = async () => {
    await zip.add(
      "manifest.json",
      new TextReader(`${JSON.stringify(manifest, null, 2)}\n`),
      { signal }
    );
    for (const { path, text } of exportMarkdown(manifest)) {
      signal.throwIfAborted();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Keep a single ZIP entry in flight.
      await zip.add(path, new TextReader(text), { signal });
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
      const entry = await zip.add(path, bytes, { signal });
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
    logger.warn({
      operation: "download_library_export",
      code: "EXPORT_STREAM_FAILED",
    });
    // The response body errors before a partial ZIP can be finalized.
    await output.writable.abort(new Error(unavailableMessage));
  });
  return output.readable;
};

export const downloadLibraryExport = async (request: Request) => {
  try {
    const owner = await getOwner(request.headers);
    if (!owner) {
      return new Response("Unauthorized", { status: 401, headers });
    }
    const snapshot = await readExportSnapshot(owner.id);
    return new Response(streamExport(snapshot, request.signal), {
      headers: {
        ...headers,
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="library-export.zip"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    logger.warn({
      operation: "download_library_export",
      code: "EXPORT_SNAPSHOT_FAILED",
    });
    return new Response(unavailableMessage, { headers, status: 503 });
  }
};
