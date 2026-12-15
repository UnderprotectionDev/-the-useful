import { ZipWriter } from "@zip.js/zip.js/lib/zip-core.js";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { item, itemAsset } from "@/db/schema/items";
import { relativePath } from "@/features/assets/schemas";
import type { AssetAttributes } from "@/features/items/content/schema";
import { assetReferences } from "@/features/items/content/serialization";
import { contentDocument } from "@/features/items/content/validation";
import { getOwner } from "@/server/access/owner.server";
import { logger } from "@/server/logger.server";
import { findStoredFile } from "@/server/storage/storage.server";

import { visibleIn } from "./item-record.server";

const headers = { "Cache-Control": "private, no-store" };
const unavailable = () =>
  new Response("Unable to download Item files. Try again.", {
    status: 503,
    headers,
  });
const notFound = () =>
  new Response("Item files not found.", { status: 404, headers });
const pathConflict = () =>
  new Response("Rename conflicting file paths and try again.", {
    status: 409,
    headers,
  });

const readPackage = async (ownerId: string, id: string) => {
  const db = getDatabase();
  if (!db) {
    throw new Error("Library database is unavailable.");
  }
  return await db.transaction(
    async (tx) => {
      const [entry] = await tx
        .select({ title: item.title, content: item.content })
        .from(item)
        .where(
          and(eq(item.id, id), eq(item.ownerId, ownerId), visibleIn("library"))
        );
      if (!entry) {
        return null;
      }
      const references = assetReferences(contentDocument.parse(entry.content));
      const current = await tx
        .select({ id: asset.id })
        .from(itemAsset)
        .innerJoin(asset, eq(asset.id, itemAsset.assetId))
        .where(and(eq(itemAsset.itemId, id), eq(asset.ownerId, ownerId)));
      const allowed = new Set(current.map(({ id: assetId }) => assetId));
      if (references.some(({ assetId }) => !allowed.has(assetId))) {
        throw new Error("A current Item file is unavailable.");
      }
      return { title: entry.title, references };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
};

const planPackagePaths = (references: AssetAttributes[]) => {
  const files = new Map<string, string>();
  const folders = new Set<string>();
  const unpathed = [];
  for (const { assetId, filename, relativePath: path } of references) {
    if (path === null || path === undefined) {
      unpathed.push({ assetId, filename });
      continue;
    }
    const previous = files.get(path);
    if (folders.has(path) || (previous !== undefined && previous !== assetId)) {
      return null;
    }
    for (
      let slash = path.indexOf("/");
      slash !== -1;
      slash = path.indexOf("/", slash + 1)
    ) {
      const parent = path.slice(0, slash);
      if (files.has(parent)) {
        return null;
      }
      folders.add(parent);
    }
    files.set(path, assetId);
  }

  const seen = new Set<string>();
  const displaced: { assetId: string; filename: string }[] = [];
  for (const { assetId, filename } of unpathed) {
    const key = `${assetId}/${filename}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    if (filename.includes("/") || !relativePath.safeParse(filename).success) {
      displaced.push({ assetId, filename: encodeURIComponent(filename) });
    } else if (
      folders.has(filename) ||
      (files.has(filename) && files.get(filename) !== assetId)
    ) {
      displaced.push({ assetId, filename });
    } else {
      files.set(filename, assetId);
    }
  }

  let index = 1;
  let fallback = "_files";
  while (files.has(fallback) || folders.has(fallback)) {
    index += 1;
    fallback = `_files-${index}`;
  }
  for (const [offset, { assetId, filename }] of displaced.entries()) {
    const directory = `${fallback}/${offset + 1}`;
    const candidate = `${directory}/${filename}`;
    files.set(
      relativePath.safeParse(candidate).success
        ? candidate
        : `${directory}/${assetId}`,
      assetId
    );
  }
  return files;
};

type StoredFile = NonNullable<Awaited<ReturnType<typeof findStoredFile>>>;

const streamPackage = (
  entries: { path: string; file: StoredFile }[],
  signal: AbortSignal
) => {
  const output = new TransformStream<Uint8Array, Uint8Array>();
  const zip = new ZipWriter(output.writable, {
    useWebWorkers: false,
    preventClose: true,
  });
  const write = async () => {
    for (const { path, file } of entries) {
      signal.throwIfAborted();
      // oxlint-disable-next-line eslint/no-await-in-loop -- one entry at a time keeps ZIP output streaming with backpressure.
      const entry = await zip.add(path, file.stream(), { level: 0, signal });
      if (entry.uncompressedSize !== file.size) {
        throw new Error("Incomplete stored file.");
      }
    }
    await zip.close();
    await output.writable.close();
  };
  void write().catch(async () => {
    logger.warn({
      operation: "download_item_package",
      code: "PACKAGE_STREAM_FAILED",
    });
    // Abort the response body without writing a central directory for a partial ZIP.
    await output.writable.abort(
      new Error("Unable to finish Item file package.")
    );
  });
  return output.readable;
};

export const downloadItemPackage = async (request: Request, itemId: string) => {
  const owner = await getOwner(request.headers);
  if (!owner) {
    return new Response("Unauthorized", { status: 401, headers });
  }
  const id = z.uuid().safeParse(itemId);
  if (!id.success) {
    return notFound();
  }

  try {
    const data = await readPackage(owner.id, id.data);
    if (!data || data.references.length === 0) {
      return notFound();
    }
    const paths = planPackagePaths(data.references);
    if (!paths) {
      return pathConflict();
    }
    const storedFiles = new Map<string, StoredFile>();
    const entries = [];
    for (const [path, assetId] of paths) {
      request.signal.throwIfAborted();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Items edited over time can have many files; bound concurrent R2 calls.
      const file = storedFiles.get(assetId) ?? (await findStoredFile(assetId));
      if (!file) {
        return unavailable();
      }
      storedFiles.set(assetId, file);
      entries.push({ path, file });
    }
    const filename = encodeURIComponent(`${data.title}.zip`).replaceAll(
      /['()*]/gu,
      (character) => `%${Buffer.from(character).toString("hex")}`
    );
    return new Response(streamPackage(entries, request.signal), {
      headers: {
        ...headers,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    logger.warn({
      operation: "download_item_package",
      code: "PACKAGE_READ_FAILED",
    });
    return unavailable();
  }
};
